"use client";
import clsx from "clsx";
import { AlertTriangle, CheckCircle2, Loader2, X } from "lucide-react";
import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";

export const cx = clsx;

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cx("size-4 animate-spin", className)} aria-hidden />;
}

type Tone = "neutral" | "ok" | "warn" | "bad" | "info" | "primary";
const tones: Record<Tone, string> = {
  neutral: "bg-info-50 text-ink-2",
  ok: "bg-ok-50 text-ok",
  warn: "bg-warn-50 text-warn",
  bad: "bg-bad-50 text-bad",
  info: "bg-info-50 text-ink-2",
  primary: "bg-primary-50 text-primary",
};
export function Badge({ tone = "neutral", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return <span title={title} className={cx("badge", tones[tone], className)}>{children}</span>;
}
export function Dot({ tone }: { tone: Tone }) {
  const c = { neutral: "bg-ink-3", ok: "bg-ok", warn: "bg-warn", bad: "bg-bad", info: "bg-ink-3", primary: "bg-primary" }[tone];
  return <span className={cx("inline-block size-1.5 rounded-full", c)} />;
}

export function Field({ label, children, hint, error, className }: { label: string; children: ReactNode; hint?: string; error?: string; className?: string }) {
  return (
    <label className={cx("block", className)}>
      <span className="label">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-[12px] text-bad">{error}</span> : hint ? <span className="mt-1 block text-[12px] text-ink-3">{hint}</span> : null}
    </label>
  );
}

function useEsc(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
}

/** Painel lateral para funções complementares. */
export function Sheet({ open, onClose, title, subtitle, children, footer, width = "max-w-[640px]" }: {
  open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; width?: string;
}) {
  useEsc(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-navy/25" onClick={onClose} />
      <aside className={cx("absolute inset-y-0 right-0 flex w-full animate-slide-in flex-col bg-white shadow-[var(--shadow-panel)]", width)}>
        <header className="flex items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[16px] font-semibold tracking-[-0.01em]">{title}</h2>
            {subtitle && <div className="mt-0.5 text-[12.5px] text-ink-3">{subtitle}</div>}
          </div>
          <button className="btn-ghost btn-sm -mr-1.5" onClick={onClose} aria-label="Fechar"><X className="size-4" /></button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
      </aside>
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, size = "max-w-[480px]" }: {
  open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; size?: string;
}) {
  useEsc(open, onClose);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fade-in bg-navy/30" onClick={onClose} />
      <div className={cx("relative max-h-[92vh] w-full animate-pop overflow-hidden rounded-t-xl bg-white shadow-xl sm:rounded-xl", size)}>
        <header className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <button className="btn-ghost btn-sm -mr-1.5" onClick={onClose} aria-label="Fechar"><X className="size-4" /></button>
        </header>
        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="flex justify-end gap-2 border-t border-line bg-[#fafbfd] px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}

// ---------- Toasts ----------
interface ToastItem { id: number; tone: "ok" | "bad"; text: string }
const ToastCtx = createContext<(tone: "ok" | "bad", text: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const push = useCallback((tone: "ok" | "bad", text: string) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, tone, text }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4500);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-[60] flex w-[min(92vw,420px)] -translate-x-1/2 flex-col gap-2" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex animate-pop items-start gap-2.5 rounded-lg bg-navy px-3.5 py-2.5 text-[13px] text-white shadow-lg">
            {t.tone === "ok" ? <CheckCircle2 className="mt-px size-4 shrink-0 text-emerald-300" /> : <AlertTriangle className="mt-px size-4 shrink-0 text-amber-300" />}
            <span>{t.text}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 grid size-10 place-items-center rounded-full bg-primary-50 text-primary">{icon}</div>
      <p className="text-[14px] font-medium">{title}</p>
      {text && <p className="mt-1 max-w-sm text-[13px] text-ink-3">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Kpi({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "primary" | "warn" }) {
  return (
    <div className="px-5 py-4">
      <div className="kicker">{label}</div>
      <div className={cx("num mt-1.5 text-[26px] font-semibold leading-none tracking-[-0.02em]", tone === "primary" && "text-primary", tone === "warn" && "text-warn")}>{value}</div>
      {hint && <div className="mt-1.5 text-[12px] text-ink-3">{hint}</div>}
    </div>
  );
}

export function Notice({ tone = "info", children, title }: { tone?: "info" | "warn" | "bad" | "ok"; children: ReactNode; title?: string }) {
  const c = { info: "border-line bg-[#f8fafc] text-ink-2", warn: "border-warn/25 bg-warn-50 text-[#7a4206]", bad: "border-bad/25 bg-bad-50 text-[#8a231e]", ok: "border-ok/25 bg-ok-50 text-[#0b5e41]" }[tone];
  return (
    <div className={cx("rounded-lg border px-3.5 py-2.5 text-[12.5px] leading-relaxed", c)}>
      {title && <div className="mb-0.5 font-semibold">{title}</div>}
      {children}
    </div>
  );
}

/** Executa uma ação do servidor com estado de carregamento e toast de sucesso/erro. */
export function useAction() {
  const toast = useToast();
  const [pending, setPending] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<{ ok: boolean; error?: string; data?: T }>, success?: string) => {
    setPending(true);
    try {
      const r = await fn();
      if (!r.ok) { toast("bad", r.error ?? "Não foi possível concluir"); return null; }
      if (success) toast("ok", success);
      return (r.data ?? true) as T | true;
    } catch {
      toast("bad", "Falha de comunicação com o servidor");
      return null;
    } finally {
      setPending(false);
    }
  }, [toast]);
  return { run, pending };
}
