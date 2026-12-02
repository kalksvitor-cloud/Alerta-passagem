"""Autenticação por sessão opaca (cookie HttpOnly) e token de ingestão por conta."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response, WebSocket
from pydantic import BaseModel

from . import audit
from .config import settings
from .db import tx
from .security import DUMMY_HASH, login_limiter, new_token, token_hash, verify_password

COOKIE = "cairo_session"
router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginIn(BaseModel):
    email: str
    password: str


def _client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")
    return (fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "?"))


def _user_from_token(token: str | None) -> dict | None:
    if not token:
        return None
    with tx() as conn:
        return conn.execute(
            """SELECT u.id, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
               WHERE s.token_hash=%s AND s.revoked_at IS NULL AND s.expires_at > now() AND u.active""",
            (token_hash(token),),
        ).fetchone()


def current_user(request: Request) -> dict:
    user = _user_from_token(request.cookies.get(COOKIE))
    if not user:
        raise HTTPException(401, "não autenticado")
    if request.method not in ("GET", "HEAD", "OPTIONS") and request.headers.get("x-requested-with") != "cairo":
        raise HTTPException(403, "cabeçalho X-Requested-With ausente")
    return user


def require_admin(user: dict = Depends(current_user)) -> dict:
    if user["role"] != "admin":
        raise HTTPException(403, "permissão insuficiente")
    return user


def ws_user(ws: WebSocket) -> dict | None:
    return _user_from_token(ws.cookies.get(COOKIE))


def executor_account(authorization: str = Header(default="")) -> dict:
    if not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "token ausente")
    with tx() as conn:
        acc = conn.execute(
            "SELECT id, environment FROM accounts WHERE ingest_token_hash=%s",
            (token_hash(authorization[7:].strip()),),
        ).fetchone()
    if not acc:
        raise HTTPException(401, "token inválido")
    return acc


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response):
    ip = _client_ip(request)
    email = body.email.strip().lower()
    if not (login_limiter.allow(f"ip:{ip}") and login_limiter.allow(f"email:{email}")):
        raise HTTPException(429, "muitas tentativas; aguarde alguns minutos")
    with tx() as conn:
        u = conn.execute("SELECT id, email, role, password_hash, active FROM users WHERE email=%s",
                         (email,)).fetchone()
        ok = verify_password(body.password, u["password_hash"] if u else DUMMY_HASH)
        if not (u and ok and u["active"]):
            audit.append(conn, account_id=None, type_="login_falhou", payload={"email": email, "ip": ip},
                         source="usuario", actor=email)
            u = None
    if u is None:
        raise HTTPException(401, "credenciais inválidas")
    with tx() as conn:
        token = new_token()
        expires = datetime.now(timezone.utc) + timedelta(hours=settings.session_hours)
        conn.execute(
            "INSERT INTO sessions (token_hash, user_id, expires_at, ip, user_agent) VALUES (%s,%s,%s,%s,%s)",
            (token_hash(token), u["id"], expires, ip, request.headers.get("user-agent", "")[:300]),
        )
        conn.execute("UPDATE users SET last_login_at=now() WHERE id=%s", (u["id"],))
        audit.append(conn, account_id=None, type_="login", payload={"ip": ip}, source="usuario", actor=email)
    login_limiter.reset(f"email:{email}")
    response.set_cookie(COOKIE, token, httponly=True, secure=settings.cookie_secure, samesite="strict",
                        max_age=settings.session_hours * 3600, path="/")
    return {"email": u["email"], "role": u["role"]}


@router.post("/logout")
def logout(request: Request, response: Response, user: dict = Depends(current_user)):
    with tx() as conn:
        conn.execute("UPDATE sessions SET revoked_at=now() WHERE token_hash=%s",
                     (token_hash(request.cookies.get(COOKIE, "")),))
    response.delete_cookie(COOKIE, path="/")
    return {"ok": True}


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return user
