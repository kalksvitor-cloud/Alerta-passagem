import os
import sys
from pathlib import Path

os.environ.setdefault("DATABASE_URL", "postgresql://cairo:cairo@localhost:5432/cairo_test")
os.environ["REALTIME"] = "0"
os.environ["COOKIE_SECURE"] = "0"

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "api"))
sys.path.insert(0, str(ROOT / "bridge"))

import psycopg  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from cairo_api.security import hash_password, new_token, token_hash  # noqa: E402

PASSWORD = "senha-de-teste-123"


@pytest.fixture()
def db_url():
    url = os.environ["DATABASE_URL"]
    with psycopg.connect(url, autocommit=True) as c:
        c.execute("DROP SCHEMA public CASCADE; CREATE SCHEMA public;")
    return url


@pytest.fixture()
def app_client(db_url):
    from cairo_api import db as dbmod
    from cairo_api import security
    from cairo_api.main import app

    security.login_limiter._hits.clear()
    dbmod.close_pool()
    with TestClient(app) as client:
        with psycopg.connect(db_url, autocommit=True) as c:
            c.execute("INSERT INTO users (email, password_hash, role) VALUES (%s,%s,'admin'), (%s,%s,'leitura')",
                      ("admin@cairo.local", hash_password(PASSWORD), "leitor@cairo.local", hash_password(PASSWORD)))
            tokens = {}
            for env in ("real", "simulacao"):
                tok = new_token()
                c.execute("INSERT INTO accounts (name, broker_server, mt5_login, environment, ingest_token_hash) "
                          "VALUES (%s,'Broker-Server',123456,%s,%s)", (f"Conta {env}", env, token_hash(tok)))
                tokens[env] = tok
        client.tokens = tokens
        yield client
    dbmod.close_pool()


def login(client, email="admin@cairo.local"):
    r = client.post("/api/auth/login", json={"email": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return r


H = {"X-Requested-With": "cairo"}
