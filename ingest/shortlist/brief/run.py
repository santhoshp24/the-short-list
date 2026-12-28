"""AI Brief job: make this week's edition if it is missing. Run: python -m shortlist.brief.run [--by-hand]

The repository is public and so are its job logs. Print counts, cost and error types only: never the focus text, a
finding, a link or an error message from outside.
"""
import os
import sys
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import psycopg

from shortlist.brief import store
from shortlist.brief.check import check_edition
from shortlist.brief.research import DEFAULT_MODEL, BriefError, Spend, research, write_up

MAX_ATTEMPTS = 3
INDIA = ZoneInfo("Asia/Kolkata")
FRIDAY = 4
COVERED_LINKS_SHOWN = 80


def edition_day(now: datetime) -> date:
    """The Friday whose edition is due: a new one from 8:00 on Friday, India time."""
    day = (now.astimezone(INDIA) - timedelta(hours=8)).date()
    return day - timedelta(days=(day.weekday() - FRIDAY) % 7)


def _describe(error: Exception) -> str:
    if isinstance(error, BriefError):
        return str(error)
    status = getattr(error, "status_code", None)
    return type(error).__name__ + (f" {status}" if isinstance(status, int) else "")


def make_edition(db_url: str, client, model: str, now: datetime, spend: Spend) -> dict:
    today = now.astimezone(INDIA).date()
    covered = store.used_links(db_url)
    notes, pages = research(client, model, store.get_focus(db_url), covered[:COVERED_LINKS_SHOWN], today, spend)
    draft = write_up(client, model, notes, spend)
    edition, dropped = check_edition(draft, pages, set(covered), today)
    print(f"opened {len(pages)} pages, kept {len(edition['findings'])} findings, dropped {len(dropped)}")
    for reason in sorted(set(dropped)):
        print(f"  dropped {dropped.count(reason)}: {reason}")
    if dropped and not edition["findings"]:
        raise BriefError("no finding passed the checks")
    return edition


def run_brief(db_url: str, client, model: str, now: datetime, by_hand: bool = False) -> int:
    day = edition_day(now)
    state = store.get_state(db_url, day)
    if state.ready:
        print(f"edition {day} is already published")
        return 0
    if state.attempts >= MAX_ATTEMPTS and not by_hand:
        print(f"edition {day} failed {state.attempts} times; start the job by hand to try again")
        return 0
    attempt = store.start_attempt(db_url, day, now)
    print(f"edition {day}: attempt {attempt}")
    spend, edition, failure = Spend(), None, None
    try:
        edition = make_edition(db_url, client, model, now, spend)
        store.publish(db_url, day, edition, " + ".join(spend.models), now)
    except Exception as error:  # noqa: BLE001 - the message could hold private text, so only its type is printed
        failure = _describe(error)
    store.add_cost(db_url, day, spend.usd)
    print(f"about ${spend.usd:.2f}, {spend.searches} searches")
    if failure:
        print(f"failed: {failure}", file=sys.stderr)
        return 1
    print(f"published {len(edition['findings'])} findings")
    return 0


def main(argv: list[str] | None = None) -> int:
    by_hand = "--by-hand" in (sys.argv[1:] if argv is None else argv)
    missing = [name for name in ("DATABASE_URL", "ANTHROPIC_API_KEY") if not os.environ.get(name)]
    if missing:
        print(f"AI Brief is not set up: {' and '.join(missing)} missing from the repository secrets (README, section 7)")
        return 2 if by_hand else 0
    import anthropic

    try:
        return run_brief(
            os.environ["DATABASE_URL"], anthropic.Anthropic(), os.environ.get("BRIEF_MODEL") or DEFAULT_MODEL,
            datetime.now(timezone.utc), by_hand,
        )
    except psycopg.errors.UndefinedTable:
        print("AI Brief is not set up: run supabase/migrations/0003_ai_brief.sql in Supabase (README, section 7)")
        return 2 if by_hand else 0
    except psycopg.Error as error:
        print(f"database error: {type(error).__name__}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
