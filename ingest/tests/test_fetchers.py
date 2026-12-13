import json
from datetime import datetime, timezone
from pathlib import Path

import httpx
import respx

from shortlist.fetchers import fetch_source, load_sources
from shortlist.models import SourceConfig

FIX = Path(__file__).parent / "fixtures"
SINCE = datetime(2026, 12, 12, 0, 0, tzinfo=timezone.utc)
RSS = SourceConfig("economist-latest", "The Economist", "rss", "https://feeds.example-news.com/latest.xml", "world", True)


def _client():
    return httpx.Client(timeout=5)


@respx.mock
def test_rss_parses_items():
    respx.get(RSS.url).mock(return_value=httpx.Response(200, text=(FIX / "economist_latest.xml").read_text()))
    res = fetch_source(RSS, _client(), SINCE)
    assert res.error is None
    assert [a.headline for a in res.articles] == ["Ports brace for longer routes", "Central banks hold rates"]
    first = res.articles[0]
    assert first.url == "https://www.example-news.com/briefing/2026/12/13/ports-brace"
    assert first.snippet == "Shipping lines & insurers adjust."
    assert first.image_url == "https://cdn.example-news.com/img/ports.jpg"
    assert first.published_at == datetime(2026, 12, 13, 6, 0, tzinfo=timezone.utc)
    assert first.source_id == "economist-latest"


@respx.mock
def test_rss_broken_xml_returns_error():
    respx.get(RSS.url).mock(return_value=httpx.Response(200, text=(FIX / "broken.xml").read_text()))
    res = fetch_source(RSS, _client(), SINCE)
    assert res.articles == []
    assert res.error


@respx.mock
def test_http_error_returns_error():
    respx.get(RSS.url).mock(return_value=httpx.Response(503))
    res = fetch_source(RSS, _client(), SINCE)
    assert res.articles == [] and "503" in res.error


@respx.mock
def test_timeout_returns_error():
    respx.get(RSS.url).mock(side_effect=httpx.ReadTimeout("slow"))
    res = fetch_source(RSS, _client(), SINCE)
    assert res.articles == []
    assert "timeout" in res.error.lower()


@respx.mock
def test_non_https_items_dropped():
    respx.get(RSS.url).mock(return_value=httpx.Response(200, text=(FIX / "economist_latest.xml").read_text()))
    res = fetch_source(RSS, _client(), SINCE)
    assert all(a.url.startswith("https://") for a in res.articles)
    assert "Insecure link item" not in [a.headline for a in res.articles]


@respx.mock
def test_guardian_uses_key_from_env_and_never_returns_it(monkeypatch):
    monkeypatch.setenv("GUARDIAN_API_KEY", "sekret123")
    cfg = SourceConfig("guardian", "The Guardian", "guardian", "https://content.guardianapis.com/search", "world")
    route = respx.get(cfg.url).mock(return_value=httpx.Response(200, text=(FIX / "guardian.json").read_text()))
    res = fetch_source(cfg, _client(), SINCE)
    assert route.calls.last.request.url.params["api-key"] == "sekret123"
    assert [a.headline for a in res.articles] == ["Gulf shipping reroutes", "Climate deal"]
    assert res.articles[0].snippet == "Vessels divert."

    respx.get(cfg.url).mock(return_value=httpx.Response(403, text="bad key sekret123"))
    res = fetch_source(cfg, _client(), SINCE)
    assert res.error and "sekret123" not in res.error


@respx.mock
def test_currents_parses_and_drops_bad_links(monkeypatch):
    monkeypatch.setenv("CURRENTS_API_KEY", "k")
    cfg = SourceConfig("currents", "Currents", "currents", "https://api.currentsapi.services/v1/latest-news", "world")
    respx.get(cfg.url).mock(return_value=httpx.Response(200, text=(FIX / "currents.json").read_text()))
    res = fetch_source(cfg, _client(), SINCE)
    assert [a.url for a in res.articles] == ["https://tech.example.org/on-device-ai"]
    assert res.articles[0].image_url is None


@respx.mock
def test_missing_api_key_is_an_error_not_a_crash(monkeypatch):
    monkeypatch.delenv("CURRENTS_API_KEY", raising=False)
    cfg = SourceConfig("currents", "Currents", "currents", "https://api.currentsapi.services/v1/latest-news", "world")
    res = fetch_source(cfg, _client(), SINCE)
    assert res.articles == [] and "CURRENTS_API_KEY" in res.error


@respx.mock
def test_hn_top_filters_to_stories_with_urls():
    cfg = SourceConfig("hn", "Hacker News", "hn", "https://hacker-news.firebaseio.com/v0", "ai-tech")
    respx.get(f"{cfg.url}/topstories.json").mock(return_value=httpx.Response(200, text=(FIX / "hn_top.json").read_text()))
    items = json.loads((FIX / "hn_items.json").read_text())
    for item_id, item in items.items():
        respx.get(f"{cfg.url}/item/{item_id}.json").mock(return_value=httpx.Response(200, json=item))
    res = fetch_source(cfg, _client(), SINCE)
    assert [a.headline for a in res.articles] == ["A new open model tops coding benchmarks"]


def test_load_sources_reads_yaml():
    sources = load_sources(Path(__file__).parents[1] / "sources.yaml")
    ids = [s.id for s in sources]
    assert len(ids) == len(set(ids))
    assert "economist-latest" in ids
    topics = {"world", "india", "business", "ai-tech", "data-bi", "science", "cricket", "culture"}
    assert all(s.default_topic in topics for s in sources)
    assert all(s.kind in {"rss", "guardian", "currents", "hn"} for s in sources)


@respx.mock
def test_hn_stops_at_deadline():
    cfg = SourceConfig("hn", "Hacker News", "hn", "https://hacker-news.firebaseio.com/v0", "ai-tech")
    respx.get(f"{cfg.url}/topstories.json").mock(return_value=httpx.Response(200, json=[101, 101, 101, 101]))
    item = json.loads((FIX / "hn_items.json").read_text())["101"]
    route = respx.get(f"{cfg.url}/item/101.json").mock(return_value=httpx.Response(200, json=item))
    ticks = iter([0, 10, 70, 80, 90, 100])
    res = fetch_source(cfg, _client(), SINCE, deadline_s=60, clock=lambda: next(ticks))
    assert route.call_count == 1
    assert len(res.articles) == 1 and res.error is None


@respx.mock
def test_one_bad_entry_does_not_fail_source(monkeypatch):
    monkeypatch.setenv("CURRENTS_API_KEY", "k")
    cfg = SourceConfig("currents", "Currents", "currents", "https://api.currentsapi.services/v1/latest-news", "world")
    payload = {"news": [
        {"title": "Good", "description": "", "url": "https://a.example.org/good", "image": None, "published": "2026-12-13 02:00:00 +0000"},
        {"title": "Bad date", "description": "", "url": "https://a.example.org/bad", "image": None, "published": "yesterday"},
    ]}
    respx.get(cfg.url).mock(return_value=httpx.Response(200, json=payload))
    res = fetch_source(cfg, _client(), SINCE)
    assert res.error is None
    assert [a.headline for a in res.articles] == ["Good"]
