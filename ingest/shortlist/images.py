"""Find a picture for each article: the feed's own image, an <img> in the feed text, or the page's sharing image."""
import time
from collections.abc import Callable
from dataclasses import replace
from html.parser import HTMLParser
from urllib.parse import urljoin, urlsplit

import httpx

from shortlist.clean import is_safe_url
from shortlist.models import Article

PAGE_TIMEOUT_S = 8
MAX_PAGE_BYTES = 300_000  # sharing images sit in <head>; no need to read whole pages
LOOKUP_LIMIT = 60  # per run
LOOKUP_DEADLINE_S = 120  # per run
SKIP_HOSTS = {"news.google.com"}  # redirect pages, not articles


class _MetaParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.meta: dict[str, str] = {}

    def handle_starttag(self, tag, attrs):
        if tag != "meta":
            return
        a = {k.lower(): (v or "") for k, v in attrs}
        key = (a.get("property") or a.get("name") or "").lower()
        if key in {"og:image", "og:image:secure_url", "twitter:image"} and a.get("content"):
            self.meta.setdefault(key, a["content"].strip())


class _ImgParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.found: str | None = None

    def handle_starttag(self, tag, attrs):
        if tag != "img" or self.found:
            return
        a = {k.lower(): (v or "") for k, v in attrs}
        if a.get("width") in {"0", "1"} or a.get("height") in {"0", "1"}:
            return  # tracking pixel
        if is_safe_url(a.get("src")):
            self.found = a["src"].strip()


def extract_og_image(html: str, page_url: str) -> str | None:
    parser = _MetaParser()
    try:
        parser.feed(html)
    except Exception:
        return None
    for key in ("og:image:secure_url", "og:image", "twitter:image"):
        if key in parser.meta:
            url = urljoin(page_url, parser.meta[key])
            return url if is_safe_url(url) else None
    return None


def first_inline_image(html: str | None) -> str | None:
    if not html:
        return None
    parser = _ImgParser()
    try:
        parser.feed(html)
    except Exception:
        return None
    return parser.found


def _read_head(client: httpx.Client, url: str) -> str | None:
    try:
        with client.stream("GET", url, timeout=PAGE_TIMEOUT_S, headers={"Accept": "text/html"}) as resp:
            content_type = resp.headers.get("content-type", "text/html").lower()
            if resp.status_code != 200 or not (content_type.startswith("text/") or "html" in content_type):
                return None
            body = b""
            for chunk in resp.iter_bytes():
                body += chunk
                if len(body) >= MAX_PAGE_BYTES or b"</head>" in body:
                    break
            return body.decode(resp.encoding or "utf-8", errors="replace")
    except httpx.HTTPError:
        return None


def enrich_images(
    articles: list[Article],
    client: httpx.Client,
    limit: int = LOOKUP_LIMIT,
    deadline_s: float = LOOKUP_DEADLINE_S,
    clock: Callable[[], float] = time.monotonic,
) -> list[Article]:
    """Fill image_url from each page's sharing image, for articles that have none. Never raises."""
    start = clock()
    looked = 0
    out = []
    for a in articles:
        if (
            a.image_url
            or looked >= limit
            or urlsplit(a.url).hostname in SKIP_HOSTS
            or clock() - start > deadline_s
        ):
            out.append(a)
            continue
        looked += 1
        html = _read_head(client, a.url)
        image = extract_og_image(html, a.url) if html else None
        out.append(replace(a, image_url=image) if image else a)
    return out
