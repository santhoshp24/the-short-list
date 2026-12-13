"""Turn untrusted feed text and links into safe plain text and canonical https URLs."""
import html
import re
from html.parser import HTMLParser
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

TRACKING_PARAMS = {"fbclid", "gclid", "mc_cid", "mc_eid", "ref", "cmpid"}
_SKIP_TAGS = {"script", "style", "noscript", "template"}
_CONTROL = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self._skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in _SKIP_TAGS:
            self._skip += 1
        elif tag in {"br", "p", "div", "li"}:
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag in _SKIP_TAGS and self._skip:
            self._skip -= 1

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)


def clean_text(raw: str | None, max_len: int) -> str:
    """Plain text: tags and scripts removed, entities decoded, whitespace collapsed, cut at a word."""
    if not raw:
        return ""
    parser = _TextExtractor()
    parser.feed(_CONTROL.sub("", raw))
    parser.close()
    text = html.unescape("".join(parser.parts))
    text = re.sub(r"\s+", " ", _CONTROL.sub("", text)).strip()
    if len(text) <= max_len:
        return text
    cut = text[: max_len - 1]
    if text[max_len - 1] != " " and " " in cut:
        cut = cut[: cut.rfind(" ")]
    return cut.rstrip(" ,;:-") + "…"


def is_safe_url(url: str | None) -> bool:
    if not url or any(ord(ch) < 32 or ord(ch) == 127 for ch in url):
        return False
    parts = urlsplit(url.strip())
    return parts.scheme == "https" and bool(parts.netloc)


def canonical_url(url: str | None) -> str | None:
    """https only; host lower-cased; fragment and tracking parameters removed. None if unsafe."""
    if not is_safe_url(url):
        return None
    parts = urlsplit(url.strip())
    query = [
        (k, v)
        for k, v in parse_qsl(parts.query, keep_blank_values=True)
        if not k.lower().startswith("utm_") and k.lower() not in TRACKING_PARAMS
    ]
    return urlunsplit(("https", parts.netloc.lower(), parts.path or "/", urlencode(query), ""))
