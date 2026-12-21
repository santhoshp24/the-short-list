from dataclasses import replace
from datetime import datetime, timezone

import httpx
import respx

from shortlist.images import enrich_images, extract_og_image, first_inline_image
from shortlist.models import Article

NOW = datetime(2026, 12, 15, 12, 0, tzinfo=timezone.utc)


def art(url: str, image: str | None = None) -> Article:
    return Article("src", url, "Headline", "", NOW, image)


def test_og_image_from_meta():
    html = '<html><head><meta property="og:image" content="https://cdn.site.com/a.jpg"></head></html>'
    assert extract_og_image(html, "https://site.com/story") == "https://cdn.site.com/a.jpg"


def test_twitter_image_when_no_og():
    html = '<meta name="twitter:image" content="https://cdn.site.com/t.png">'
    assert extract_og_image(html, "https://site.com/story") == "https://cdn.site.com/t.png"


def test_relative_image_made_absolute():
    html = '<meta property="og:image" content="/img/a.jpg">'
    assert extract_og_image(html, "https://site.com/news/story") == "https://site.com/img/a.jpg"


def test_insecure_or_missing_image_is_none():
    assert extract_og_image('<meta property="og:image" content="http://x.com/a.jpg">', "https://x.com/s") is None
    assert extract_og_image("<html><head></head></html>", "https://x.com/s") is None


def test_first_inline_image_skips_tracking_pixels():
    html = '<img src="https://t.com/p.gif" width="1" height="1"><p><img src="https://cdn.com/photo.jpg" alt=""></p>'
    assert first_inline_image(html) == "https://cdn.com/photo.jpg"
    assert first_inline_image("no images here") is None
    assert first_inline_image(None) is None


@respx.mock
def test_enrich_fills_only_missing_and_respects_limit():
    respx.get("https://a.com/1").mock(return_value=httpx.Response(200, text='<meta property="og:image" content="https://a.com/1.jpg">'))
    respx.get("https://a.com/2").mock(return_value=httpx.Response(200, text='<meta property="og:image" content="https://a.com/2.jpg">'))
    items = [art("https://a.com/0", "https://a.com/has.jpg"), art("https://a.com/1"), art("https://a.com/2")]
    with httpx.Client() as client:
        out = enrich_images(items, client, limit=1)
    assert [a.image_url for a in out] == ["https://a.com/has.jpg", "https://a.com/1.jpg", None]


@respx.mock
def test_enrich_skips_google_news_and_survives_errors():
    respx.get("https://b.com/broken").mock(side_effect=httpx.ConnectError("down"))
    respx.get("https://b.com/html").mock(return_value=httpx.Response(200, text="<html>nothing</html>"))
    items = [art("https://news.google.com/rss/articles/abc"), art("https://b.com/broken"), art("https://b.com/html")]
    with httpx.Client() as client:
        out = enrich_images(items, client)
    assert [a.image_url for a in out] == [None, None, None]
    assert not any(r.request.url.host == "news.google.com" for r in respx.calls)


@respx.mock
def test_enrich_stops_at_deadline():
    respx.get(url__regex=r"https://c\.com/.*").mock(return_value=httpx.Response(200, text='<meta property="og:image" content="https://c.com/i.jpg">'))
    items = [art(f"https://c.com/{i}") for i in range(5)]
    ticks = iter([0, 10, 200, 210, 220, 230, 240])
    with httpx.Client() as client:
        out = enrich_images(items, client, deadline_s=120, clock=lambda: next(ticks))
    assert sum(a.image_url is not None for a in out) == 1


def test_rss_uses_inline_image_when_no_media_tag():
    from shortlist.fetchers import _rss_entry
    from shortlist.models import SourceConfig

    cfg = SourceConfig("x", "X", "rss", "https://x.com/rss", "world")
    entry = {"link": "https://x.com/a", "title": "T", "summary": '<p><img src="https://cdn.x.com/p.jpg"> Text</p>',
             "published_parsed": None, "enclosures": []}

    class E(dict):
        __getattr__ = dict.get

    out = _rss_entry(cfg, E(entry))
    assert out.image_url == "https://cdn.x.com/p.jpg"
    assert out.snippet == "Text"
