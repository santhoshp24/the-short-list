import json
from datetime import date, datetime, timezone

import psycopg
import pytest

from shortlist import db
from shortlist.brief import run as job
from shortlist.brief.run import edition_day, run_brief
from tests.brief_fakes import ENDJIN, PAGE, FakeClient, opened, reply, text

NOW = datetime(2027, 1, 1, 3, 0, tzinfo=timezone.utc)  # Friday 08:30 in India
FOCUS = "secret focus words"
FINDING = {
    "section": "fabric", "title": "Test the model first", "kind": "Implementation article", "published": "2026-12-20",
    "summary": "A table went from 13.7 seconds to 1.8 seconds.", "use": "Save results first.", "limits": "One visual.",
    "test": {"do": "Save 20 results.", "pass_if": "All 20 match."}, "figure": None, "bars": None,
    "sources": [{"name": "endjin", "url": ENDJIN}],
}


def good_client(*findings):
    draft = json.dumps({"findings": list(findings or [FINDING]), "notice": None})
    return FakeClient(reply(opened(ENDJIN, PAGE), text("Notes"), searches=4), reply(text(draft)))


def row(url, day="2027-01-01"):
    with psycopg.connect(url) as c:
        return c.execute(
            "select status, attempts, edition, cost_usd, model from ai_briefs where edition_day = %s", (day,)
        ).fetchone()


@pytest.mark.parametrize(
    "utc,day",
    [
        ("2027-01-01T02:29", date(2026, 12, 25)),  # Friday 07:59 in India: last week's is still the current one
        ("2027-01-01T02:30", date(2027, 1, 1)),
        ("2027-01-03T12:00", date(2027, 1, 1)),
        ("2027-01-08T02:00", date(2027, 1, 1)),
    ],
)
def test_edition_day(utc, day):
    assert edition_day(datetime.fromisoformat(utc).replace(tzinfo=timezone.utc)) == day


def test_makes_the_edition_once(db_url):
    assert run_brief(db_url, good_client(), "claude-opus-5-6", NOW) == 0
    status, attempts, edition, cost, model = row(db_url)
    assert (status, attempts, model) == ("ready", 1, "claude-opus-5-6")
    assert edition["findings"][0]["title"] == "Test the model first" and float(cost) == pytest.approx(1.488)
    idle = FakeClient()
    assert run_brief(db_url, idle, "claude-opus-5-6", NOW, by_hand=True) == 0
    assert idle.requests == []


def test_next_week_skips_links_already_used(db_url):
    run_brief(db_url, good_client(), "m", NOW)
    later = datetime(2027, 1, 8, 3, 0, tzinfo=timezone.utc)
    client = good_client()
    assert run_brief(db_url, client, "m", later) == 1
    assert ENDJIN in client.requests[0]["messages"][0]["content"]
    assert row(db_url, "2027-01-08")[0] == "pending"


def test_stops_after_three_failures_until_started_by_hand(db_url):
    for _ in range(3):
        assert run_brief(db_url, FakeClient(RuntimeError("boom")), "m", NOW) == 1
    idle = FakeClient()
    assert run_brief(db_url, idle, "m", NOW) == 0
    assert idle.requests == [] and row(db_url)[:2] == ("pending", 3)
    assert run_brief(db_url, good_client(), "m", NOW, by_hand=True) == 0
    assert row(db_url)[:2] == ("ready", 4)


def test_a_failed_run_still_records_its_cost(db_url):
    client = FakeClient(reply(text("Notes"), stop="pause_turn"), RuntimeError("boom"))
    assert run_brief(db_url, client, "claude-opus-5-6", NOW) == 1
    assert float(row(db_url)[3]) == pytest.approx(0.724)


def test_a_quiet_week_is_published_as_a_short_edition(db_url):
    client = FakeClient(reply(text("Little met the bar.")), reply(text('{"findings": [], "notice": null}')))
    assert run_brief(db_url, client, "m", NOW) == 0
    assert row(db_url)[2] == {"findings": [], "notice": None}


def test_uses_the_focus_box_and_keeps_the_log_clean(db_url, capsys):
    with psycopg.connect(db_url, autocommit=True) as c:
        c.execute("insert into profiles(user_id, interest_profile) values (gen_random_uuid(), %s)", (FOCUS,))
    client = good_client(FINDING, {**FINDING, "summary": "It took 99 seconds."})
    assert run_brief(db_url, client, "m", NOW) == 0
    run_brief(db_url, FakeClient(RuntimeError(f"rejected: {FOCUS} {ENDJIN}")), "m", datetime(2027, 1, 9, tzinfo=timezone.utc))
    assert FOCUS in client.requests[0]["messages"][0]["content"]
    out = "".join(capsys.readouterr())
    assert "failed: RuntimeError" in out and "dropped 1: number not on page" in out
    for private in (FOCUS, "endjin", "Test the model"):
        assert private not in out


def test_not_set_up_costs_nothing(db_url, monkeypatch, capsys):
    monkeypatch.setenv("DATABASE_URL", db_url)
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    assert job.main([]) == 0 and job.main(["--by-hand"]) == 2
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    with psycopg.connect(db_url, autocommit=True) as c:
        c.execute("drop table ai_briefs")
    assert job.main([]) == 0 and job.main(["--by-hand"]) == 2
    assert "0003_ai_brief.sql" in capsys.readouterr().out


def test_news_purge_leaves_editions_alone(db_url):
    run_brief(db_url, good_client(), "m", NOW)
    with db.connect(db_url) as conn:
        db.purge_old(conn, datetime(2028, 1, 1, tzinfo=timezone.utc))
    assert row(db_url)[0] == "ready"
