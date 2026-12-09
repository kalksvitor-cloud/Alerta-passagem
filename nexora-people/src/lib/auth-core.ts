import crypto from "node:crypto";
import type { Queryable } from "./db";

export type Role = "admin" | "rh" | "financeiro";

export function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}
export function verifyPassword(pw: string, stored: string) {
  const [alg, s, h] = stored.split("$");
  if (alg !== "scrypt" || !s || !h) return false;
  const expected = Buffer.from(h, "base64");
  const got = crypto.scryptSync(pw, Buffer.from(s, "base64"), expected.length, { N: 16384, r: 8, p: 1 });
  return crypto.timingSafeEqual(expected, got);
}
export function validatePasswordStrength(pw: string) {
  return pw.length >= 10 && /[a-zA-Z]/.test(pw) && /\d/.test(pw);
}
export const tokenHash = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

export async function createUser(q: Queryable, email: string, name: string, role: Role, password: string) {
  if (!validatePasswordStrength(password)) throw new Error("A senha deve ter ao menos 10 caracteres, com letras e números");
  const r = await q.query<{ id: number }>("INSERT INTO users (email, name, role, password_hash) VALUES (lower($1),$2,$3,$4) RETURNING id", [email.trim(), name.trim(), role, hashPassword(password)]);
  return r.rows[0].id;
}

