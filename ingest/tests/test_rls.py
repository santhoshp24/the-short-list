import uuid

import psycopg
import pytest

from tests.conftest import act_as

OWNER = "santosh@example.com"


def _seed(url: str, owner_uid: str, other_uid: str) -> None:
    with psycopg.connect(url, autocommit=True) as c:
        c.execute("insert into allowed_users(email) values (%s)", (OWNER,))
        c.execute(
            "insert into stories(id, topic, headline, first_seen, last_updated) "
            "values (gen_random_uuid(), 'world', 'Gulf shipping reroutes', now(), now())"
        )
        c.execute("insert into saved_items(user_id, headline, url) values (%s, 'Mine', 'https://a.com/1')", (owner_uid,))
        c.execute("insert into saved_items(user_id, headline, url) values (%s, 'Theirs', 'https://a.com/2')", (other_uid,))


def test_rls_enabled_on_every_table(db_url):
    with psycopg.connect(db_url) as c:
        rows = c.execute(
            "select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace "
            "where n.nspname = 'public' and c.relkind = 'r'"
        ).fetchall()
    assert rows, "no tables found"
    assert [name for name, rls in rows if not rls] == []


def test_anon_reads_nothing(db_url):
    _seed(db_url, str(uuid.uuid4()), str(uuid.uuid4()))
    with psycopg.connect(db_url) as c:
        act_as(c, "anon")
        assert c.execute("select count(*) from stories").fetchone()[0] == 0
        assert c.execute("select count(*) from allowed_users").fetchone()[0] == 0


def test_unlisted_email_reads_nothing(db_url):
    _seed(db_url, str(uuid.uuid4()), str(uuid.uuid4()))
    with psycopg.connect(db_url) as c:
        act_as(c, "authenticated", "stranger@example.com", str(uuid.uuid4()))
        assert c.execute("select count(*) from stories").fetchone()[0] == 0


def test_allowed_email_reads_news(db_url):
    _seed(db_url, str(uuid.uuid4()), str(uuid.uuid4()))
    with psycopg.connect(db_url) as c:
        act_as(c, "authenticated", OWNER, str(uuid.uuid4()))
        assert c.execute("select count(*) from stories").fetchone()[0] == 1


def test_allowed_email_cannot_write_news(db_url):
    _seed(db_url, str(uuid.uuid4()), str(uuid.uuid4()))
    with psycopg.connect(db_url) as c:
        act_as(c, "authenticated", OWNER, str(uuid.uuid4()))
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute(
                "insert into stories(id, topic, headline, first_seen, last_updated) "
                "values (gen_random_uuid(), 'world', 'x', now(), now())"
            )


def test_saved_items_owner_only(db_url):
    owner_uid, other_uid = str(uuid.uuid4()), str(uuid.uuid4())
    _seed(db_url, owner_uid, other_uid)
    with psycopg.connect(db_url) as c:
        act_as(c, "authenticated", OWNER, owner_uid)
        rows = c.execute("select headline from saved_items").fetchall()
    assert rows == [("Mine",)]
