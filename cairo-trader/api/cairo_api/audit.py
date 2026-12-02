"""Registro auditável append-only com cadeia de hash por conta."""
from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timezone
from typing import Any

import psycopg

GENESIS = "0" * 64


def canonical(payload: Any) -> str:
    return json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str)


def compute_hash(prev_hash: str, event_uid: str, type_: str, ts_source: datetime, payload: Any) -> str:
    ts = ts_source.astimezone(timezone.utc).isoformat()
    material = "|".join([prev_hash, event_uid, type_, ts, canonical(payload)])
    return hashlib.sha256(material.encode()).hexdigest()


def _lock_key(account_id: int | None) -> int:
    return 7_000_000 + (account_id or 0)


def append(
    conn: psycopg.Connection,
    *,
    account_id: int | None,
    type_: str,
    payload: dict,
    source: str,
    ts_source: datetime | None = None,
    event_uid: str | None = None,
    instance_id: str | None = None,
    seq: int | None = None,
    actor: str | None = None,
) -> int | None:
    """Acrescenta um evento. Retorna o id, ou None se `event_uid` já existia."""
    event_uid = event_uid or str(uuid.uuid4())
    ts_source = ts_source or datetime.now(timezone.utc)
    conn.execute("SELECT pg_advisory_xact_lock(%s)", (_lock_key(account_id),))
    if conn.execute("SELECT 1 FROM events WHERE event_uid = %s", (event_uid,)).fetchone():
        return None
    row = conn.execute(
        "SELECT hash FROM events WHERE account_id IS NOT DISTINCT FROM %s ORDER BY id DESC LIMIT 1",
        (account_id,),
    ).fetchone()
    prev = row["hash"] if row else GENESIS
    h = compute_hash(prev, event_uid, type_, ts_source, payload)
    r = conn.execute(
        """INSERT INTO events (account_id, event_uid, source, instance_id, seq, type, ts_source,
                               actor, payload, prev_hash, hash)
           VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb,%s,%s) RETURNING id""",
        (account_id, event_uid, source, instance_id, seq, type_, ts_source, actor,
         canonical(payload), prev, h),
    ).fetchone()
    return r["id"]


def verify_chain(conn: psycopg.Connection, account_id: int | None) -> dict:
    """Recalcula a cadeia inteira da conta e aponta o primeiro elo quebrado."""
    prev = GENESIS
    count = 0
    cur = conn.execute(
        """SELECT id, event_uid, type, ts_source, payload, prev_hash, hash
           FROM events WHERE account_id IS NOT DISTINCT FROM %s ORDER BY id""",
        (account_id,),
    )
    for r in cur:
        count += 1
        expected = compute_hash(prev, r["event_uid"], r["type"], r["ts_source"], r["payload"])
        if r["prev_hash"] != prev or r["hash"] != expected:
            return {"ok": False, "checked": count, "broken_at_id": r["id"]}
        prev = r["hash"]
    return {"ok": True, "checked": count, "head": prev}
