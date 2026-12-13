"""All database reads and writes for the ingest job. Runs as the service role (bypasses row-level security)."""
from datetime import datetime, timedelta

import numpy as np
import psycopg
from pgvector.psycopg import register_vector

from shortlist.group import StoryRef
from shortlist.models import Article, SourceConfig

RETENTION_DAYS = 30


def connect(url: str) -> psycopg.Connection:
    conn = psycopg.connect(url)
    register_vector(conn)
    return conn


def upsert_sources(conn: psycopg.Connection, sources: list[SourceConfig]) -> None:
    for s in sources:
        conn.execute(
            """insert into sources (id, name, kind, url, default_topic, paywalled, active)
               values (%s, %s, %s, %s, %s, %s, true)
               on conflict (id) do update set name = excluded.name, kind = excluded.kind, url = excluded.url,
                 default_topic = excluded.default_topic, paywalled = excluded.paywalled, active = true""",
            (s.id, s.name, s.kind, s.url, s.default_topic, s.paywalled),
        )


def mark_source(conn: psycopg.Connection, source_id: str, ok: bool, error: str | None, now: datetime) -> None:
    if ok:
        conn.execute("update sources set last_success_at = %s, last_error = null where id = %s", (now, source_id))
    else:
        conn.execute("update sources set last_error = %s where id = %s", (error, source_id))


def known_urls(conn: psycopg.Connection, urls: list[str]) -> set[str]:
    if not urls:
        return set()
    rows = conn.execute("select url from articles where url = any(%s)", (urls,)).fetchall()
    return {r[0] for r in rows}


def recent_stories(conn: psycopg.Connection, now: datetime, window_hours: int = 36) -> list[StoryRef]:
    rows = conn.execute(
        """select s.id, avg(a.embedding), s.last_updated
           from stories s join articles a on a.story_id = s.id
           where s.last_updated >= %s and a.embedding is not null
           group by s.id, s.last_updated""",
        (now - timedelta(hours=window_hours),),
    ).fetchall()
    return [StoryRef(str(r[0]), _as_list(r[1]), r[2]) for r in rows]


def _as_list(v) -> list[float]:
    v = v.to_list() if hasattr(v, "to_list") else v
    return [float(x) for x in v]


def insert_articles_and_stories(
    conn: psycopg.Connection,
    assignments: list[tuple[Article, str]],
    embeddings: dict[str, list[float]],
    topics: dict[str, str],
    now: datetime,
) -> int:
    """Create new stories, insert articles, then refresh counts and headlines of touched stories."""
    new_ids: dict[str, str] = {}
    touched: set[str] = set()
    inserted = 0
    for article, story_ref in assignments:
        if story_ref.startswith("new:"):
            if story_ref not in new_ids:
                new_ids[story_ref] = str(
                    conn.execute(
                        "insert into stories (topic, headline, first_seen, last_updated) values (%s, %s, %s, %s) returning id",
                        (topics[article.source_id], article.headline, now, now),
                    ).fetchone()[0]
                )
            story_id = new_ids[story_ref]
        else:
            story_id = story_ref
        cur = conn.execute(
            """insert into articles (source_id, url, headline, snippet, image_url, published_at, fetched_at, embedding, story_id)
               values (%s, %s, %s, %s, %s, %s, %s, %s, %s) on conflict (url) do nothing""",
            (
                article.source_id, article.url, article.headline, article.snippet, article.image_url,
                article.published_at, now, np.array(embeddings[article.url], dtype=np.float32), story_id,
            ),
        )
        if cur.rowcount:
            inserted += 1
            touched.add(story_id)
    for story_id in touched:
        conn.execute(
            """update stories s set
                 last_updated = least(%s, (select max(a.published_at) from articles a where a.story_id = s.id)),
                 outlet_count = (select count(distinct so.name) from articles a join sources so on so.id = a.source_id
                                 where a.story_id = s.id),
                 headline = (select a.headline from articles a where a.story_id = s.id
                             order by a.published_at asc, a.fetched_at asc limit 1)
               where s.id = %s""",
            (now, story_id),
        )
    return inserted


def purge_old(conn: psycopg.Connection, now: datetime) -> int:
    """Delete unsaved articles older than the retention window, then stories left with no articles and no saves."""
    cutoff = now - timedelta(days=RETENTION_DAYS)
    cur = conn.execute(
        """delete from articles a
           where a.published_at < %s
             and not exists (select 1 from saved_items si where si.article_id = a.id)
             and not exists (select 1 from saved_items si where si.story_id = a.story_id)""",
        (cutoff,),
    )
    conn.execute(
        """delete from stories s
           where not exists (select 1 from articles a where a.story_id = s.id)
             and not exists (select 1 from saved_items si where si.story_id = s.id)"""
    )
    return cur.rowcount
