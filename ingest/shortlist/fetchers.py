"""Fetch one source and return cleaned articles. Never raises: failures come back as SourceResult.error."""
import calendar
import os
import time
from collections.abc import Callable
from datetime import datetime, timezone
from pathlib import Path

import feedparser
import httpx
import yaml

from shortlist.clean import canonical_url, clean_text, is_safe_url
from shortlist.images import first_inline_image
from shortlist.models import Article, SourceConfig, SourceResult

USER_AGENT = "TheShortList/1.0 (+personal reader)"
HEADLINE_MAX = 300
SNIPPET_MAX = 500
HN_TOP_N = 60
HN_MIN_SCORE = 100
SOURCE_DEADLINE_S = 90  # wall-clock limit per source, so one slow source can't eat the job's time
ENTRY_ERRORS = (KeyError, ValueError, TypeError, AttributeError, IndexError, OverflowError)
API_KEYS = {"guardian": "GUARDIAN_API_KEY", "currents": "CURRENTS_API_KEY"}


class FetchError(Exception):
    """A failure whose message is safe to store and log."""


def make_client() -> httpx.Client:
    return httpx.Client(timeout=20, headers={"User-Agent": USER_AGENT}, follow_redirects=True)


def load_sources(path: Path) -> list[SourceConfig]:
    data = yaml.safe_load(Path(path).read_text())
    return [SourceConfig(**entry) for entry in data["sources"]]


def _article(cfg, url, headline, snippet, published, image) -> Article | None:
    clean_url = canonical_url(url)
    title = clean_text(headline, HEADLINE_MAX)
    if not clean_url or not title:
        return None
    return Article(
        source_id=cfg.id,
        url=clean_url,
        headline=title,
        snippet=clean_text(snippet, SNIPPET_MAX),
        published_at=published,
        image_url=image if is_safe_url(image) else None,
    )


def _get(client: httpx.Client, url: str, **kwargs) -> httpx.Response:
    try:
        resp = client.get(url, **kwargs)
    except httpx.TimeoutException:
        raise FetchError("timeout")
    except httpx.HTTPError as exc:
        raise FetchError(f"network error: {type(exc).__name__}")
    if resp.status_code != 200:
        raise FetchError(f"HTTP {resp.status_code}")
    return resp


def _rss(cfg: SourceConfig, client: httpx.Client) -> list[Article]:
    feed = feedparser.parse(_get(client, cfg.url).content)
    if not feed.entries:
        raise FetchError("no items in feed" + (" (malformed XML)" if feed.bozo else ""))
    out = []
    for e in feed.entries:
        try:
            out.append(_rss_entry(cfg, e))
        except ENTRY_ERRORS:
            continue  # one malformed item must not sink the whole source
    return out


def _rss_entry(cfg: SourceConfig, e) -> Article | None:
    parsed = e.get("published_parsed") or e.get("updated_parsed")
    published = (
        datetime.fromtimestamp(calendar.timegm(parsed), tz=timezone.utc) if parsed else datetime.now(timezone.utc)
    )
    image = None
    for key in ("media_content", "media_thumbnail"):
        if e.get(key):
            image = e[key][0].get("url")
            break
    if not image:
        for enc in e.get("enclosures", []):
            if str(enc.get("type", "")).startswith("image/"):
                image = enc.get("href")
                break
    if not image:
        content = e.get("content") or []
        image = first_inline_image(e.get("summary")) or (first_inline_image(content[0].get("value")) if content else None)
    return _article(cfg, e.get("link"), e.get("title"), e.get("summary"), published, image)


def _key(cfg: SourceConfig) -> str:
    name = API_KEYS[cfg.kind]
    value = os.environ.get(name)
    if not value:
        raise FetchError(f"{name} is not set")
    return value


def _guardian(cfg: SourceConfig, client: httpx.Client, since: datetime) -> list[Article]:
    params = {
        "api-key": _key(cfg),
        "section": "world|technology|business|science",
        "show-fields": "trailText,thumbnail",
        "page-size": 50,
        "order-by": "newest",
        "from-date": since.date().isoformat(),
    }
    data = _get(client, cfg.url, params=params).json()
    out = []
    for r in data.get("response", {}).get("results", []):
        try:
            fields = r.get("fields", {})
            published = datetime.fromisoformat(r["webPublicationDate"].replace("Z", "+00:00"))
            out.append(_article(cfg, r.get("webUrl"), r.get("webTitle"), fields.get("trailText"), published, fields.get("thumbnail")))
        except ENTRY_ERRORS:
            continue
    return out


def _currents(cfg: SourceConfig, client: httpx.Client) -> list[Article]:
    data = _get(client, cfg.url, params={"language": "en"}, headers={"Authorization": _key(cfg)}).json()
    out = []
    for n in data.get("news", []):
        try:
            published = datetime.strptime(n["published"], "%Y-%m-%d %H:%M:%S %z")
            out.append(_article(cfg, n.get("url"), n.get("title"), n.get("description"), published, n.get("image")))
        except ENTRY_ERRORS:
            continue
    return out


def _hn(cfg: SourceConfig, client: httpx.Client, deadline_s: float, clock: Callable[[], float]) -> list[Article]:
    start = clock()
    ids = _get(client, f"{cfg.url}/topstories.json").json()[:HN_TOP_N]
    out = []
    for item_id in ids:
        if clock() - start > deadline_s:
            break  # keep what we have rather than run past the time limit
        try:
            item = _get(client, f"{cfg.url}/item/{item_id}.json").json()
        except FetchError:
            continue
        if not item or item.get("type") != "story" or not item.get("url") or item.get("score", 0) < HN_MIN_SCORE:
            continue
        try:
            published = datetime.fromtimestamp(item["time"], tz=timezone.utc)
            out.append(_article(cfg, item["url"], item.get("title"), "", published, None))
        except ENTRY_ERRORS:
            continue
    return out


def fetch_source(
    cfg: SourceConfig,
    client: httpx.Client,
    since: datetime,
    deadline_s: float = SOURCE_DEADLINE_S,
    clock: Callable[[], float] = time.monotonic,
) -> SourceResult:
    try:
        if cfg.kind == "rss":
            items = _rss(cfg, client)
        elif cfg.kind == "guardian":
            items = _guardian(cfg, client, since)
        elif cfg.kind == "currents":
            items = _currents(cfg, client)
        elif cfg.kind == "hn":
            items = _hn(cfg, client, deadline_s, clock)
        else:
            raise FetchError(f"unknown kind {cfg.kind}")
    except FetchError as exc:
        return SourceResult(cfg.id, [], str(exc))
    except Exception as exc:  # malformed payloads must not stop the run
        return SourceResult(cfg.id, [], f"parse error: {type(exc).__name__}")
    articles = [a for a in items if a is not None and a.published_at >= since]
    return SourceResult(cfg.id, articles, None)
