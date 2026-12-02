"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { api, Account } from "./api";

type Kind = "status" | "account" | "risk" | "positions" | "history" | "metrics" | "decisions"
  | "alerts" | "events" | "reconciliation";

type LiveCtx = {
  accounts: Account[];
  account: Account | null;
  setAccountId: (id: number) => void;
  connected: boolean;          // WebSocket do painel
  tick: Record<string, number>; // contador por tipo de recurso
  user: { email: string; role: string } | null;
};

const Ctx = createContext<LiveCtx>(null as unknown as LiveCtx);
export const useLive = () => useContext(Ctx);

export function LiveProvider({ children }: { children: React.ReactNode }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountIdState] = useState<number | null>(null);
  const [connected, setConnected] = useState(false);
  const [tick, setTick] = useState<Record<string, number>>({});
  const [user, setUser] = useState<LiveCtx["user"]>(null);

  useEffect(() => {
    api("/api/auth/me").then(setUser).catch(() => {});
    api<Account[]>("/api/accounts").then((list) => {
      setAccounts(list);
      const saved = Number(localStorage.getItem("cairo.account"));
      const pick = list.find((a) => a.id === saved) ?? list[0];
      if (pick) setAccountIdState(pick.id);
    }).catch(() => {});
  }, []);

  const setAccountId = useCallback((id: number) => {
    localStorage.setItem("cairo.account", String(id));
    setAccountIdState(id);
  }, []);

  const bump = useCallback((kinds: string[]) => {
    setTick((t) => {
      const n = { ...t };
      for (const k of kinds) n[k] = (n[k] ?? 0) + 1;
      return n;
    });
  }, []);

  // WebSocket com reconexão exponencial; se cair, o polling abaixo garante atualização.
  useEffect(() => {
    if (!accountId) return;
    let ws: WebSocket | null = null;
    let stop = false;
    let retry = 1000;
    let ping: ReturnType<typeof setInterval>;
    const open = () => {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      const base = process.env.NEXT_PUBLIC_WS_URL || `${proto}://${location.host}/ws`;
      ws = new WebSocket(`${base}?account_id=${accountId}`);
      ws.onopen = () => {
        setConnected(true);
        retry = 1000;
        ping = setInterval(() => ws?.readyState === 1 && ws.send("ping"), 25000);
      };
      ws.onmessage = (e) => {
        try {
          const m = JSON.parse(e.data);
          const kinds: string[] = m.kinds ?? [];
          if (kinds.includes("pong") || kinds.includes("hello")) return;
          bump([...kinds, "status", "alerts", "events"]);
        } catch {}
      };
      ws.onclose = () => {
        clearInterval(ping);
        setConnected(false);
        if (!stop) setTimeout(open, (retry = Math.min(retry * 2, 30000)));
      };
    };
    open();
    return () => {
      stop = true;
      clearInterval(ping);
      ws?.close();
    };
  }, [accountId, bump]);

  // Polling: 15 s sem WebSocket, 60 s como rede de segurança com WebSocket.
  useEffect(() => {
    if (!accountId) return;
    const id = setInterval(
      () => bump(["status", "account", "risk", "positions", "history", "metrics", "decisions", "alerts", "events"]),
      connected ? 60000 : 15000,
    );
    return () => clearInterval(id);
  }, [accountId, connected, bump]);

  const account = accounts.find((a) => a.id === accountId) ?? null;
  return (
    <Ctx.Provider value={{ accounts, account, setAccountId, connected, tick, user }}>{children}</Ctx.Provider>
  );
}

/** Busca um recurso da conta atual e recarrega quando um dos `kinds` muda. */
export function useResource<T>(path: ((accountId: number) => string) | null, kinds: Kind[]) {
  const { account, tick } = useLive();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const key = kinds.map((k) => tick[k] ?? 0).join(".");
  const url = account && path ? path(account.id) : null;
  const lastUrl = useRef<string | null>(null);

  const load = useCallback(() => {
    if (!url) return;
    api<T>(url)
      .then((d) => { setData(d); setError(null); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [url]);

  useEffect(() => {
    if (lastUrl.current !== url) {
      lastUrl.current = url;
      setLoading(true);
      setData(null);
    }
    load();
  }, [url, key, load]);

  return { data, error, loading, reload: load };
}
