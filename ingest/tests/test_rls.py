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


def _new_check(c, uid: str) -> str:
    conv = c.execute(
        "insert into check_conversations(user_id, title) values (%s, 'GDP grew 8%%') returning id", (uid,)
    ).fetchone()[0]
    c.execute(
        "insert into check_messages(conversation_id, user_id, role, content) values (%s, %s, 'user', 'GDP grew 8%%')",
        (conv, uid),
    )
    return conv


def test_owner_can_write_and_read_own_checks(db_url):
    owner = str(uuid.uuid4())
    _seed(db_url, owner, str(uuid.uuid4()))
    with psycopg.connect(db_url) as c:
        act_as(c, "authenticated", OWNER, owner)
        _new_check(c, owner)
        assert c.execute("select count(*) from check_conversations").fetchone()[0] == 1
        row = c.execute("select role, verdicts, sources from check_messages").fetchone()
        assert row == ("user", [], [])


def test_other_users_cannot_see_checks(db_url):
    owner = str(uuid.uuid4())
    _seed(db_url, owner, str(uuid.uuid4()))
    with psycopg.connect(db_url, autocommit=True) as c:
        _new_check(c, owner)
    with psycopg.connect(db_url) as c:
        act_as(c, "authenticated", "stranger@example.com", str(uuid.uuid4()))
        assert c.execute("select count(*) from check_conversations").fetchone()[0] == 0
        assert c.execute("select count(*) from check_messages").fetchone()[0] == 0
    with psycopg.connect(db_url) as c:
        act_as(c, "authenticated", OWNER, str(uuid.uuid4()))  # allowed email, different account
        assert c.execute("select count(*) from check_messages").fetchone()[0] == 0


def test_cannot_insert_check_for_someone_else(db_url):
    owner = str(uuid.uuid4())
    _seed(db_url, owner, str(uuid.uuid4()))
    with psycopg.connect(db_url) as c:
        act_as(c, "authenticated", OWNER, owner)
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute("insert into check_conversations(user_id, title) values (%s, 'x')", (str(uuid.uuid4()),))


def test_deleting_conversation_deletes_messages(db_url):
    owner = str(uuid.uuid4())
    _seed(db_url, owner, str(uuid.uuid4()))
    with psycopg.connect(db_url) as c:
        act_as(c, "authenticated", OWNER, owner)
        conv = _new_check(c, owner)
        c.execute("delete from check_conversations where id = %s", (conv,))
        assert c.execute("select count(*) from check_messages").fetchone()[0] == 0


def test_check_message_role_is_limited(db_url):
    owner = str(uuid.uuid4())
    _seed(db_url, owner, str(uuid.uuid4()))
    with psycopg.connect(db_url) as c:
        act_as(c, "authenticated", OWNER, owner)
        conv = _new_check(c, owner)
        with pytest.raises(psycopg.errors.CheckViolation):
            c.execute(
                "insert into check_messages(conversation_id, user_id, role, content) values (%s, %s, 'system', 'x')",
                (conv, owner),
            )
