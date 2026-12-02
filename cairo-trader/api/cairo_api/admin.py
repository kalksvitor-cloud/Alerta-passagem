"""Administração por linha de comando.

  python -m cairo_api.admin migrate
  python -m cairo_api.admin create-user EMAIL [--role admin|leitura]        (senha pedida no terminal)
  python -m cairo_api.admin create-account NOME SERVIDOR LOGIN real|demo|simulacao [--currency USD]
  python -m cairo_api.admin rotate-token ACCOUNT_ID

O token de ingestão é exibido uma única vez; só o hash fica no banco.
"""
from __future__ import annotations

import argparse
import getpass
import sys

import psycopg

from .config import settings
from .db import migrate
from .security import hash_password, new_token, token_hash


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(prog="cairo_api.admin")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("migrate")
    u = sub.add_parser("create-user")
    u.add_argument("email")
    u.add_argument("--role", default="admin", choices=["admin", "leitura"])
    u.add_argument("--password-stdin", action="store_true")
    a = sub.add_parser("create-account")
    a.add_argument("name")
    a.add_argument("server")
    a.add_argument("login", type=int)
    a.add_argument("environment", choices=["real", "demo", "simulacao"])
    a.add_argument("--currency", default="USD")
    r = sub.add_parser("rotate-token")
    r.add_argument("account_id", type=int)
    args = ap.parse_args(argv)

    if args.cmd == "migrate":
        print("aplicadas:", migrate() or "nenhuma")
        return 0
    with psycopg.connect(settings.database_url) as conn:
        if args.cmd == "create-user":
            pw = sys.stdin.readline().rstrip("\n") if args.password_stdin else getpass.getpass("Senha: ")
            if len(pw) < 12:
                print("senha deve ter ao menos 12 caracteres", file=sys.stderr)
                return 2
            conn.execute(
                "INSERT INTO users (email, password_hash, role) VALUES (%s,%s,%s) "
                "ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash, role=EXCLUDED.role",
                (args.email.strip().lower(), hash_password(pw), args.role),
            )
            print("usuário salvo:", args.email)
        elif args.cmd == "create-account":
            tok = new_token()
            row = conn.execute(
                "INSERT INTO accounts (name, broker_server, mt5_login, environment, currency, ingest_token_hash) "
                "VALUES (%s,%s,%s,%s,%s,%s) RETURNING id",
                (args.name, args.server, args.login, args.environment, args.currency, token_hash(tok)),
            ).fetchone()
            print(f"conta {row[0]} criada ({args.environment}).")
            print("TOKEN DE INGESTÃO (guarde agora, não será exibido de novo):")
            print(tok)
        elif args.cmd == "rotate-token":
            tok = new_token()
            n = conn.execute("UPDATE accounts SET ingest_token_hash=%s WHERE id=%s",
                             (token_hash(tok), args.account_id)).rowcount
            if not n:
                print("conta não encontrada", file=sys.stderr)
                return 1
            print("NOVO TOKEN (o anterior deixou de valer):")
            print(tok)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
