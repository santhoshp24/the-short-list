import uuid

import psycopg
import pytest

from tests.conftest import ROOT, act_as

OWNER = "santosh@example.com"


@pytest.fixture
def seeded(db_url):
    with psycopg.connect(db_url, autocommit=True) as c:
        c.execute("insert into allowed_users(email) values (%s)", (OWNER,))
        c.execute("insert into ai_briefs(edition_day, status, edition) values ('2027-01-01', 'ready', '{\"findings\": []}')")
    return db_url


def test_allowed_user_reads_but_cannot_write(seeded):
    with psycopg.connect(seeded) as c:
        act_as(c, "authenticated", OWNER, str(uuid.uuid4()))
        assert c.execute("select count(*) from ai_briefs").fetchone()[0] == 1
        assert c.execute("update ai_briefs set attempts = 9").rowcount == 0
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute("insert into ai_briefs(edition_day) values ('2027-01-08')")


@pytest.mark.parametrize("role,email", [("anon", None), ("authenticated", "stranger@example.com")])
def test_everyone_else_reads_nothing(seeded, role, email):
    with psycopg.connect(seeded) as c:
        act_as(c, role, email, str(uuid.uuid4()))
        assert c.execute("select count(*) from ai_briefs").fetchone()[0] == 0


def test_script_can_run_twice(seeded):
    with psycopg.connect(seeded, autocommit=True) as c:
        c.execute((ROOT / "supabase" / "migrations" / "0003_ai_brief.sql").read_text())
        assert c.execute("select count(*) from ai_briefs").fetchone()[0] == 1
