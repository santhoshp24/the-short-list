import hashlib
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import psycopg
import respx

from shortlist.models import SourceConfig
from shortlist.run import run_ingest

FIX = Path(__file__).parent / "fixtures"
NOW = datetime(2026, 12, 13, 12, 0, tzinfo=timezone.utc)
FEED_A = SourceConfig("feed-a", "Outlet A", "rss", "https://a.example.com/rss", "world", True)
FEED_B = SourceConfig("feed-b", "Outlet B", "rss", "https://b.example.com/rss", "business")


class FakeEmbedder:
    """Same text -> same vector; different texts -> roughly orthogonal vectors."""

    def embed(self, texts):
        out = []
        for t in texts:
            seed = hashlib.sha256(t.split(". ")[0].encode()).digest()
            vals = [((seed[i % 32] * (i + 7)) % 251) / 125.0 - 1.0 for i in range(384)]
            out.append(vals)
        return out


def rss(items):
    body = "".join(
        f"<item><title>{t}</title><link>{u}</link><description>d</description><pubDate>{p}</pubDate></item>"
        for t, u, p in items
    )
    return f'<?xml version="1.0"?><rss version="2.0"><channel><title>x</title>{body}</channel></rss>'


A_ITEMS = [
    ("Gulf shipping reroutes", "https://a.example.com/gulf?utm_source=rss", "Sun, 13 Dec 2026 06:00:00 +0000"),
    ("Rates on hold", "https://a.example.com/rates", "Sun, 13 Dec 2026 05:00:00 +0000"),
]
B_ITEMS = [
    ("Gulf shipping reroutes", "https://b.example.com/gulf-story", "Sun, 13 Dec 2026 08:00:00 +0000"),
    ("Rates on hold", "https://a.example.com/rates?fbclid=zz", "Sun, 13 Dec 2026 05:00:00 +0000"),
]


def _run(db_url, sources):
    # Article pages (looked up for sharing images) answer 404 in these tests.
    respx.get(url__regex=r"https://[ab]\.example\.com/(?!rss$).*").mock(return_value=httpx.Response(404))
    with httpx.Client() as client:
        return run_ingest(db_url, sources, client, FakeEmbedder(), NOW)


def _count(db_url, sql):
    with psycopg.connect(db_url) as c:
        return c.execute(sql).fetchone()[0]


@respx.mock
def test_run_is_idempotent(db_url):
    respx.get(FEED_A.url).mock(return_value=httpx.Response(200, text=rss(A_ITEMS)))
    assert _run(db_url, [FEED_A]) == 0
    first = (_count(db_url, "select count(*) from articles"), _count(db_url, "select count(*) from stories"))
    assert _run(db_url, [FEED_A]) == 0
    second = (_count(db_url, "select count(*) from articles"), _count(db_url, "select count(*) from stories"))
    assert first == second == (2, 2)


@respx.mock
def test_same_article_with_tracking_params_stored_once(db_url):
    respx.get(FEED_A.url).mock(return_value=httpx.Response(200, text=rss(A_ITEMS)))
    respx.get(FEED_B.url).mock(return_value=httpx.Response(200, text=rss(B_ITEMS)))
    _run(db_url, [FEED_A, FEED_B])
    assert _count(db_url, "select count(*) from articles where url = 'https://a.example.com/rates'") == 1


@respx.mock
def test_failed_source_does_not_stop_others(db_url):
    respx.get(FEED_A.url).mock(return_value=httpx.Response(500))
    respx.get(FEED_B.url).mock(return_value=httpx.Response(200, text=rss(B_ITEMS)))
    assert _run(db_url, [FEED_A, FEED_B]) == 0
    assert _count(db_url, "select count(*) from articles") == 2
    with psycopg.connect(db_url) as c:
        a = c.execute("select last_error, last_success_at from sources where id = 'feed-a'").fetchone()
        b = c.execute("select last_error, last_success_at from sources where id = 'feed-b'").fetchone()
    assert a[0] == "HTTP 500" and a[1] is None
    assert b[0] is None and b[1] is not None


@respx.mock
def test_story_counts_update(db_url):
    respx.get(FEED_A.url).mock(return_value=httpx.Response(200, text=rss(A_ITEMS)))
    _run(db_url, [FEED_A])
    respx.get(FEED_B.url).mock(return_value=httpx.Response(200, text=rss(B_ITEMS)))
    _run(db_url, [FEED_A, FEED_B])
    with psycopg.connect(db_url) as c:
        row = c.execute(
            "select s.outlet_count, s.headline, s.topic from stories s join articles a on a.story_id = s.id "
            "where a.url = 'https://b.example.com/gulf-story'"
        ).fetchone()
    assert row == (2, "Gulf shipping reroutes", "world")


@respx.mock
def test_purge_keeps_saved(db_url):
    respx.get(FEED_A.url).mock(return_value=httpx.Response(200, text=rss(A_ITEMS)))
    _run(db_url, [FEED_A])
    with psycopg.connect(db_url, autocommit=True) as c:
        c.execute("update articles set published_at = %s", (NOW - timedelta(days=31),))
        aid = c.execute("select id from articles where url = 'https://a.example.com/rates'").fetchone()[0]
        c.execute(
            "insert into saved_items(user_id, article_id, headline, url) values (gen_random_uuid(), %s, 'x', 'https://a.example.com/rates')",
            (aid,),
        )
    respx.get(FEED_A.url).mock(return_value=httpx.Response(200, text=rss([])))
    _run(db_url, [FEED_A])
    assert _count(db_url, "select count(*) from articles") == 1
    assert _count(db_url, "select count(*) from stories") == 1


@respx.mock
def test_logs_have_no_secrets(db_url, monkeypatch, capsys):
    monkeypatch.setenv("GUARDIAN_API_KEY", "sekret123")
    guardian = SourceConfig("guardian", "The Guardian", "guardian", "https://content.guardianapis.com/search", "world")
    respx.get(guardian.url).mock(return_value=httpx.Response(403, text="invalid key sekret123"))
    _run(db_url, [guardian])
    captured = capsys.readouterr()
    assert "sekret123" not in captured.out + captured.err
    assert _count(db_url, "select count(*) from sources where last_error like '%sekret123%'") == 0


class BrokenEmbedder:
    def embed(self, texts):
        raise RuntimeError("model unavailable")


@respx.mock
def test_source_status_saved_even_if_storing_articles_fails(db_url):
    import pytest

    respx.get(FEED_A.url).mock(return_value=httpx.Response(200, text=rss(A_ITEMS)))
    respx.get(url__regex=r"https://a\.example\.com/(?!rss$).*").mock(return_value=httpx.Response(404))
    with httpx.Client() as client, pytest.raises(RuntimeError):
        run_ingest(db_url, [FEED_A], client, BrokenEmbedder(), NOW)
    assert _count(db_url, "select count(*) from sources where id = 'feed-a' and last_success_at is not null") == 1


@respx.mock
def test_story_last_updated_is_newest_article_time(db_url):
    respx.get(FEED_A.url).mock(return_value=httpx.Response(200, text=rss(A_ITEMS)))
    _run(db_url, [FEED_A])
    q = ("select s.last_updated from stories s join articles a on a.story_id = s.id "
         "where a.url = 'https://a.example.com/gulf'")
    with psycopg.connect(db_url) as c:
        assert c.execute(q).fetchone()[0] == datetime(2026, 12, 13, 6, 0, tzinfo=timezone.utc)
    respx.get(FEED_B.url).mock(return_value=httpx.Response(200, text=rss(B_ITEMS)))
    _run(db_url, [FEED_A, FEED_B])
    with psycopg.connect(db_url) as c:
        assert c.execute(q).fetchone()[0] == datetime(2026, 12, 13, 8, 0, tzinfo=timezone.utc)


@respx.mock
def test_future_dated_article_does_not_push_story_ahead_of_now(db_url):
    future = [("From the future", "https://a.example.com/future", "Mon, 14 Dec 2026 12:00:00 +0000")]
    respx.get(FEED_A.url).mock(return_value=httpx.Response(200, text=rss(future)))
    _run(db_url, [FEED_A])
    assert _count(db_url, "select count(*) from stories where last_updated > '2026-12-13T12:00:00Z'") == 0


@respx.mock
def test_run_fills_missing_image_from_article_page(db_url):
    respx.get(FEED_A.url).mock(return_value=httpx.Response(200, text=rss(A_ITEMS[:1])))
    respx.get("https://a.example.com/gulf").mock(
        return_value=httpx.Response(200, headers={"content-type": "text/html"}, text='<meta property="og:image" content="https://cdn.a.example.com/gulf.jpg">')
    )
    with httpx.Client() as client:
        run_ingest(db_url, [FEED_A], client, FakeEmbedder(), NOW)
    assert _count(db_url, "select count(*) from articles where image_url = 'https://cdn.a.example.com/gulf.jpg'") == 1


@respx.mock
def test_logs_how_many_new_articles_have_pictures_per_source(db_url, capsys):
    respx.get(FEED_A.url).mock(return_value=httpx.Response(200, text=rss(A_ITEMS[:2])))
    respx.get("https://a.example.com/gulf").mock(
        return_value=httpx.Response(200, headers={"content-type": "text/html"}, text='<meta property="og:image" content="https://cdn.a.example.com/gulf.jpg">')
    )
    respx.get(url__regex=r"https://a\.example\.com/(?!rss$|gulf$).*").mock(return_value=httpx.Response(404))
    with httpx.Client() as client:
        run_ingest(db_url, [FEED_A], client, FakeEmbedder(), NOW)
    out = capsys.readouterr().out
    assert f"pictures {FEED_A.id:22} 1/2 (1 from article pages)" in out
