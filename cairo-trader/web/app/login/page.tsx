"use client";

import { useState } from "react";
import { post } from "@/lib/api";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await post("/api/auth/login", { email, password });
      window.location.href = "/";
    } catch (err: any) {
      setError(err.status === 429 ? "Muitas tentativas. Aguarde alguns minutos." : "E-mail ou senha inválidos.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="login card" onSubmit={submit} style={{ padding: 28 }}>
        <div className="brand" style={{ padding: 0 }}>
          <div className="brand-mark">C</div>
          <div><b>CAIRO</b><small>AI TRADER</small></div>
        </div>
        <h1>Entrar no painel</h1>
        <p className="muted" style={{ margin: 0, fontSize: 13 }}>
          Acompanhamento remoto. O painel não envia ordens ao mercado.
        </p>
        <input className="input" type="email" autoComplete="username" placeholder="E-mail" required
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="input" type="password" autoComplete="current-password" placeholder="Senha" required
          value={password} onChange={(e) => setPassword(e.target.value)} />
        {error && <div className="err" role="alert">{error}</div>}
        <button className="btn primary" disabled={busy} type="submit">{busy ? "Entrando…" : "Entrar"}</button>
      </form>
    </div>
  );
}
