"""Database reads and writes for the AI Brief. Each call opens and closes its own connection: a run takes many minutes."""
from dataclasses import dataclass
from datetime import date, datetime

import psycopg
from psycopg.types.json import Jsonb

from shortlist.brief.check import normalize_url


@dataclass
class State:
    ready: bool
    attempts: int


def get_state(db_url: str, day: date) -> State:
    with psycopg.connect(db_url) as conn:
        row = conn.execute("select status = 'ready', attempts from ai_briefs where edition_day = %s", (day,)).fetchone()
    return State(*row) if row else State(False, 0)


def get_focus(db_url: str) -> str:
    """The text from the focus box. The site has one user, so the latest non-empty one is theirs."""
    with psycopg.connect(db_url) as conn:
        row = conn.execute(
            "select interest_profile from profiles where trim(interest_profile) <> '' order by updated_at desc limit 1"
        ).fetchone()
    return row[0] if row else ""


def used_links(db_url: str) -> list[str]:
    """Every link shown in an edition so far, newest edition first."""
    with psycopg.connect(db_url) as conn:
        rows = conn.execute("select edition from ai_briefs where status = 'ready' order by edition_day desc").fetchall()
    links: dict[str, None] = {}
    for (edition,) in rows:
        for item in [*edition.get("findings", []), edition.get("notice") or {}]:
            for source in item.get("sources", []):
                links[normalize_url(source["url"])] = None
    return list(links)


def start_attempt(db_url: str, day: date, now: datetime) -> int:
    """Counts the attempt before any money is spent, so a run that dies half way still counts."""
    with psycopg.connect(db_url) as conn:
        return conn.execute(
            """insert into ai_briefs (edition_day, attempts, updated_at) values (%s, 1, %s)
               on conflict (edition_day) do update set attempts = ai_briefs.attempts + 1, updated_at = excluded.updated_at
               returning attempts""",
            (day, now),
        ).fetchone()[0]


def add_cost(db_url: str, day: date, usd: float) -> None:
    with psycopg.connect(db_url) as conn:
        conn.execute("update ai_briefs set cost_usd = cost_usd + %s where edition_day = %s", (round(usd, 4), day))


def publish(db_url: str, day: date, edition: dict, model: str, now: datetime) -> None:
    with psycopg.connect(db_url) as conn:
        conn.execute(
            """update ai_briefs set status = 'ready', edition = %s, model = %s, published_at = %s, updated_at = %s
               where edition_day = %s""",
            (Jsonb(edition), model, now, now, day),
        )
