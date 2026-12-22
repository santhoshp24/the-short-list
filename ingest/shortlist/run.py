"""Ingest job entry point: fetch every source, group into stories, store, purge. Run: python -m shortlist.run"""
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx

from shortlist import db
from shortlist.embed import Embedder
from shortlist.fetchers import fetch_source, load_sources, make_client
from shortlist.group import assign_stories
from shortlist.images import enrich_images
from shortlist.models import Article, SourceConfig

FETCH_WINDOW_HOURS = 48
SECRET_ENV = ("GUARDIAN_API_KEY", "CURRENTS_API_KEY", "DATABASE_URL")


def _scrub(message: str | None) -> str | None:
    if message is None:
        return None
    for name in SECRET_ENV:
        value = os.environ.get(name)
        if value:
            message = message.replace(value, "***")
    return message


def _log_pictures(articles, from_feed: set[str]) -> None:
    """One line per source: how many new articles have a picture, and how many of those came from article pages."""
    by_source: dict[str, list] = {}
    for a in articles:
        by_source.setdefault(a.source_id, []).append(a)
    for source_id, items in sorted(by_source.items()):
        found = sum(1 for a in items if a.image_url)
        from_pages = sum(1 for a in items if a.image_url and a.url not in from_feed)
        print(f"pictures {source_id:22} {found}/{len(items)} ({from_pages} from article pages)")


def run_ingest(
    db_url: str, sources: list[SourceConfig], client: httpx.Client, embedder: Embedder, now: datetime
) -> int:
    since = now - timedelta(hours=FETCH_WINDOW_HOURS)
    topics = {s.id: s.default_topic for s in sources}
    with db.connect(db_url) as conn:
        db.upsert_sources(conn, sources)
        fresh: dict[str, Article] = {}
        for cfg in sources:
            result = fetch_source(cfg, client, since)
            error = _scrub(result.error)
            db.mark_source(conn, cfg.id, error is None, error, now)
            print(f"{cfg.id:22} {'ok  ' if error is None else 'FAIL'} {len(result.articles):4} {error or ''}")
            for a in result.articles:
                fresh.setdefault(a.url, a)
        conn.commit()  # source status survives even if storing articles fails later
        seen = db.known_urls(conn, list(fresh))
        new = [a for url, a in fresh.items() if url not in seen]
        inserted = 0
        if new:
            from_feed = {a.url for a in new if a.image_url}
            new = enrich_images(new, client)
            _log_pictures(new, from_feed)
            vectors = embedder.embed([f"{a.headline}. {a.snippet}" for a in new])
            embeddings = {a.url: v for a, v in zip(new, vectors)}
            assignments = assign_stories(list(zip(new, vectors)), db.recent_stories(conn, now), now)
            inserted = db.insert_articles_and_stories(conn, assignments, embeddings, topics, now)
        purged = db.purge_old(conn, now)
        conn.commit()
    print(f"inserted {inserted} articles, purged {purged}")
    return 0


def main() -> int:
    from shortlist.embed import FastEmbedder

    db_url = os.environ.get("DATABASE_URL")
    if not db_url:
        print("DATABASE_URL is not set", file=sys.stderr)
        return 2
    sources = load_sources(Path(__file__).resolve().parents[1] / "sources.yaml")
    embedder = FastEmbedder(cache_dir=os.environ.get("FASTEMBED_CACHE"))
    with make_client() as client:
        return run_ingest(db_url, sources, client, embedder, datetime.now(timezone.utc))


if __name__ == "__main__":
    raise SystemExit(main())
