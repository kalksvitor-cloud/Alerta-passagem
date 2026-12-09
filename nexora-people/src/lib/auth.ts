import crypto from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "./db";
import { createUser, hashPassword, tokenHash, verifyPassword } from "./auth-core";
export { createUser, hashPassword, validatePasswordStrength, verifyPassword } from "./auth-core";

import type { Role } from "./auth-core";
export type { Role } from "./auth-core";
export interface User { id: number; email: string; name: string; role: Role }

export const SESSION_COOKIE = "np_session";
const SESSION_DAYS = 7;
const MAX_FAILS = 5;
const LOCK_MIN = 15;

/** Permissões verificadas no servidor (nunca confiar no cliente). */
export const can = {
  operate: (r: Role) => r === "admin" || r === "rh", // quadro, contratação, ajustes de VT
  viewVt: (r: Role) => true && !!r,
  export: (r: Role) => !!r,
  admin: (r: Role) => r === "admin",
  viewPersonalData: (r: Role) => r === "admin" || r === "rh",
};

/** Cria o primeiro administrador a partir de variáveis de ambiente (nunca com senha fixa no código). */
export async function ensureBootstrapAdmin() {
  const db = await getDb();
  const n = await db.query<{ n: number }>("SELECT count(*)::int AS n FROM users");
  if (n.rows[0].n > 0) return;
  const email = process.env.ADMIN_EMAIL, pw = process.env.ADMIN_PASSWORD;
  if (email && pw) await createUser(db, email, "Administrador", "admin", pw);
}

export async function login(email: string, password: string): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  await ensureBootstrapAdmin();
  const db = await getDb();
  const r = await db.query<{ id: number; password_hash: string; active: boolean; failed_logins: number; locked_until: string | null }>(
    "SELECT id, password_hash, active, failed_logins, locked_until FROM users WHERE email = lower($1)", [email.trim()]);
  const u = r.rows[0];
  const generic = { ok: false as const, error: "E-mail ou senha inválidos" };
  if (!u || !u.active) { verifyPassword(password, hashPassword("timing")); return generic; }
  if (u.locked_until && new Date(u.locked_until) > new Date()) return { ok: false, error: `Acesso bloqueado temporariamente. Tente novamente em ${LOCK_MIN} minutos.` };
  if (!verifyPassword(password, u.password_hash)) {
    const fails = u.failed_logins + 1;
    if (fails >= MAX_FAILS) await db.query(`UPDATE users SET failed_logins=0, locked_until=now() + interval '${LOCK_MIN} minutes' WHERE id=$1`, [u.id]);
    else await db.query("UPDATE users SET failed_logins=$1 WHERE id=$2", [fails, u.id]);
    return generic;
  }
  await db.query("UPDATE users SET failed_logins=0, locked_until=NULL WHERE id=$1", [u.id]);
  const token = crypto.randomBytes(32).toString("base64url");
  await db.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1,$2, now() + ($3 || ' days')::interval)", [tokenHash(token), u.id, String(SESSION_DAYS)]);
  await db.query("DELETE FROM sessions WHERE expires_at < now()");
  return { ok: true, token };
}

export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
    path: "/", maxAge: SESSION_DAYS * 86400,
  });
}

export async function logout() {
  const c = await cookies();
  const t = c.get(SESSION_COOKIE)?.value;
  if (t) await (await getDb()).query("DELETE FROM sessions WHERE token_hash=$1", [tokenHash(t)]);
  c.delete(SESSION_COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const t = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!t) return null;
  const r = await (await getDb()).query<User>(
    "SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash=$1 AND s.expires_at > now() AND u.active", [tokenHash(t)]);
  return r.rows[0] ?? null;
}

/** Para páginas: redireciona ao login. */
export async function requirePageUser(): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login");
  return u;
}

export class AuthError extends Error {}
/** Para ações do servidor: lança erro se não autenticado ou sem permissão. */
export async function requireUser(check?: (r: Role) => boolean): Promise<User> {
  const u = await currentUser();
  if (!u) throw new AuthError("Sessão expirada. Entre novamente.");
  if (check && !check(u.role)) throw new AuthError("Seu perfil não tem permissão para esta ação.");
  return u;
}
