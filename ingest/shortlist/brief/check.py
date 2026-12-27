"""Checks a drafted edition against the pages opened in the same run. Anything that cannot be confirmed is dropped."""
import re
from datetime import date, timedelta
from decimal import Decimal
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

LOOK_BACK_DAYS = 28
MAX_FINDINGS = 7
MAX_WIDER = 3
SECTIONS = ("fabric", "wider")
TEXT_FIELDS = ("title", "kind", "summary", "use", "limits")

_TRACKING = re.compile(r"^(utm_.*|fbclid|gclid|mc_cid|mc_eid|ref|source)$")
_NUMBER = re.compile(r"\d+(?:,\d{3})*(?:\.\d+)?")
_QUOTE = re.compile(r"[“\"]([^“”\"]+)[”\"]")


def normalize_url(url: str) -> str:
    """One spelling for each page, so that a link can be matched however it was written."""
    try:
        parts = urlsplit(url.strip())
    except ValueError:  # not a web address, for example "https://[x"
        return ""
    host = (parts.hostname or "").removeprefix("www.")
    path = parts.path.rstrip("/")
    if host == "arxiv.org":  # /abs/1234.5678v2, /html/..., /pdf/....pdf are the same paper
        path = re.sub(r"^/(?:abs|html|pdf)/([^/]+?)(?:v\d+)?(?:\.pdf)?$", r"/abs/\1", path)
    query = urlencode([(k, v) for k, v in parse_qsl(parts.query) if not _TRACKING.match(k.lower())])
    return urlunsplit(("https", host, path, query, ""))


def _numbers(text: str) -> set[Decimal]:
    return {Decimal(n.replace(",", "")) for n in _NUMBER.findall(text)}


def _plain(text: str) -> str:
    text = text.translate(str.maketrans({"’": "'", "‘": "'", "“": '"', "”": '"', "\u00a0": " ", "–": "-", "—": "-"}))
    return re.sub(r"\s+", " ", text).lower()


def _quotes_found(text: str, page: str) -> bool:
    return all(_plain(q).strip(" .,;:!?") in page for q in _QUOTE.findall(text))


def _filled(value) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _date(value) -> date | None:
    try:
        return date.fromisoformat(value)
    except (TypeError, ValueError):
        return None


def _opened(sources, pages: dict[str, str], used: set[str]) -> list[dict] | None:
    """The sources that were opened in this run, or None if any was already used in an earlier edition."""
    kept = []
    for s in sources or []:
        url, key = s.get("url") or "", normalize_url(s.get("url") or "")
        if key in used:
            return None
        if url.startswith("https://") and key in pages and _filled(s.get("name")):
            kept.append({"name": s["name"].strip(), "url": url})
    return kept


def _check_finding(f: dict, pages: dict[str, str], used: set[str], today: date) -> tuple[dict | None, str]:
    test = f.get("test") or {}
    if f.get("section") not in SECTIONS or not all(_filled(f.get(k)) for k in TEXT_FIELDS):
        return None, "missing field"
    if not _filled(test.get("do")) or not _filled(test.get("pass_if")):
        return None, "missing field"
    published = _date(f.get("published"))
    if published is None or not today - timedelta(days=LOOK_BACK_DAYS) <= published <= today + timedelta(days=1):
        return None, "date"
    sources = _opened(f.get("sources"), pages, used)
    if sources is None:
        return None, "link used before"
    if not sources:
        return None, "link not opened"
    text = " ".join(pages[normalize_url(s["url"])] for s in sources)
    known, page = _numbers(text), _plain(text)
    claims = " ".join(f[k] for k in ("title", "summary", "limits"))
    if not _numbers(claims) <= known:
        return None, "number not on page"
    if not _quotes_found(claims, page):
        return None, "quote not on page"

    figure = f.get("figure")
    if figure and not (
        _filled(figure.get("value"))
        and _filled(figure.get("caption"))
        and _numbers(figure["value"] + " " + figure["caption"]) <= known
    ):
        figure = None
    bars = f.get("bars")
    if bars and not (
        len(bars) == 2
        and all(_filled(b.get("label")) and _filled(b.get("text")) and (b.get("value") or 0) > 0 for b in bars)
        and all(Decimal(str(b["value"])) in _numbers(b["text"]) for b in bars)
        and _numbers(" ".join(b["text"] for b in bars)) <= known
    ):
        bars = None
    kept = {k: f[k].strip() for k in TEXT_FIELDS}
    kept |= {
        "section": f["section"], "published": published.isoformat(), "sources": sources, "figure": figure or None,
        "bars": bars or None, "test": {"do": test["do"].strip(), "pass_if": test["pass_if"].strip()},
    }
    return kept, ""


def _check_notice(n: dict | None, pages: dict[str, str], used: set[str], today: date) -> dict | None:
    if not n or not all(_filled(n.get(k)) for k in ("when", "text")):
        return None
    last_day, sources = _date(n.get("last_day")), _opened(n.get("sources"), pages, used)
    if last_day is None or last_day < today or not sources:
        return None
    text = " ".join(pages[normalize_url(s["url"])] for s in sources)
    if not _numbers(n["text"]) <= _numbers(text) or not _quotes_found(n["text"], _plain(text)):
        return None
    return {"when": n["when"].strip(), "text": n["text"].strip(), "last_day": last_day.isoformat(), "sources": sources}


def check_edition(draft: dict, pages: dict[str, str], used_links: set[str], today: date) -> tuple[dict, list[str]]:
    """Returns the edition with only what passed, and one reason per dropped finding.

    `pages` maps each normalized link opened in this run to its text (empty when the text cannot be read, as for a PDF).
    """
    findings: list[dict] = []
    dropped: list[str] = []
    seen: set[str] = set()
    for f in draft.get("findings") or []:
        kept, reason = _check_finding(f, pages, used_links, today)
        if kept:
            links = {normalize_url(s["url"]) for s in kept["sources"]}
            wider = sum(1 for x in findings if x["section"] == "wider")
            if links & seen:
                kept, reason = None, "repeated link"
            elif len(findings) >= MAX_FINDINGS or (kept["section"] == "wider" and wider >= MAX_WIDER):
                kept, reason = None, "over the limit"
            else:
                seen |= links
                findings.append(kept)
        if not kept:
            dropped.append(reason)
    return {"findings": findings, "notice": _check_notice(draft.get("notice"), pages, used_links, today)}, dropped
