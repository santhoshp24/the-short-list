import os
import uuid
from pathlib import Path

import psycopg
import pytest

ADMIN_URL = os.environ.get("TEST_DATABASE_URL", "postgresql://postgres@/postgres?host=/tmp/pg&port=54329")
ROOT = Path(__file__).resolve().parents[2]
TESTS = Path(__file__).resolve().parent


def _with_db(url: str, name: str) -> str:
    base, _, query = url.partition("?")
    base = base.rsplit("/", 1)[0] + "/" + name
    return base + ("?" + query if query else "")


@pytest.fixture
def db_url():
    """A fresh database with the Supabase stand-in and every migration applied."""
    name = "tsl_" + uuid.uuid4().hex[:10]
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(f'create database "{name}"')
    url = _with_db(ADMIN_URL, name)
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute((TESTS / "supabase_shim.sql").read_text())
        for migration in sorted((ROOT / "supabase" / "migrations").glob("*.sql")):
            conn.execute(migration.read_text())
        conn.execute((TESTS / "supabase_grants.sql").read_text())
    yield url
    with psycopg.connect(ADMIN_URL, autocommit=True) as admin:
        admin.execute(f'drop database "{name}" with (force)')


def act_as(conn, role: str, email: str | None = None, uid: str | None = None) -> None:
    """Switch the current transaction to a Supabase role with the given JWT claims."""
    import json

    claims = {"role": role}
    if email:
        claims["email"] = email
    if uid:
        claims["sub"] = uid
    conn.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps(claims),))
    conn.execute(f"set local role {role}")
