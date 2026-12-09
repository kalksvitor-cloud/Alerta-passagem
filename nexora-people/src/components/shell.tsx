"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bus, ChevronsUpDown, LayoutGrid, LogOut, Settings, UserRoundPlus } from "lucide-react";
import type { User } from "@/lib/auth";
import { logoutAction } from "@/app/actions";
import { cx } from "./ui";

const NAV = [
  { href: "/vagas", label: "Quadro de vagas", icon: LayoutGrid },
  { href: "/contratacao", label: "Contratação inteligente", icon: UserRoundPlus },
  { href: "/vale-transporte", label: "Vale-transporte", icon: Bus },
];
const ROLE = { admin: "Administrador", rh: "RH", financeiro: "Financeiro / consulta" };

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid size-7 place-items-center rounded-md bg-primary text-[13px] font-bold text-white">N</div>
      <div className="leading-tight">
        <div className="text-[13.5px] font-semibold tracking-[0.02em] text-white">NEXORA</div>
        <div className="text-[10.5px] font-medium tracking-[0.18em] text-white/50">PEOPLE</div>
      </div>
    </div>
  );
}

function UserMenu({ user, up }: { user: User; up?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-white/5" aria-haspopup="menu">
        <div className="grid size-7 shrink-0 place-items-center rounded-full bg-white/10 text-[12px] font-semibold text-white">{user.name.slice(0, 1).toUpperCase()}</div>
        <div className="min-w-0 flex-1 max-lg:hidden">
          <div className="truncate text-[12.5px] font-medium text-white">{user.name}</div>
          <div className="truncate text-[11px] text-white/50">{ROLE[user.role]}</div>
        </div>
        <ChevronsUpDown className="size-3.5 text-white/40 max-lg:hidden" />
      </button>
      {open && (
        <div role="menu" className={cx("absolute z-50 w-56 animate-pop rounded-lg border border-line bg-white p-1 shadow-xl", up ? "bottom-full left-0 mb-2" : "right-0 top-full mt-2")}>
          <div className="px-2.5 py-2 text-[12px] text-ink-3">{user.email}</div>
          {user.role === "admin" && (
            <Link href="/configuracoes" onClick={() => setOpen(false)} className="flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] hover:bg-canvas">
              <Settings className="size-4 text-ink-3" /> Configurações e usuários
            </Link>
          )}
          <form action={logoutAction}>
            <button className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-bad hover:bg-bad-50"><LogOut className="size-4" /> Sair</button>
          </form>
        </div>
      )}
    </div>
  );
}

export function Shell({ user, children }: { user: User; children: React.ReactNode }) {
  const path = usePathname();
  return (
    <div className="min-h-screen">
      {/* desktop / tablet */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[68px] flex-col bg-navy px-2.5 py-4 md:flex lg:w-[232px] lg:px-3">
        <div className="px-1.5 pb-6 max-lg:flex max-lg:justify-center"><span className="max-lg:hidden"><Logo /></span><div className="grid size-7 place-items-center rounded-md bg-primary text-[13px] font-bold text-white lg:hidden">N</div></div>
        <nav className="flex flex-1 flex-col gap-0.5">
          {NAV.map((n) => {
            const active = path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} title={n.label}
                className={cx("group flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors max-lg:justify-center",
                  active ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5 hover:text-white")}>
                <n.icon className={cx("size-[17px] shrink-0", active ? "text-[#7aa2ff]" : "")} strokeWidth={1.9} />
                <span className="max-lg:hidden">{n.label}</span>
              </Link>
            );
          })}
        </nav>
        <UserMenu user={user} up />
      </aside>
      {/* celular */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-navy px-4 md:hidden">
        <Logo />
        <UserMenu user={user} />
      </header>
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-3 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map((n) => {
          const active = path.startsWith(n.href);
          return (
            <Link key={n.href} href={n.href} className={cx("flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-medium", active ? "text-primary" : "text-ink-3")}>
              <n.icon className="size-5" strokeWidth={1.9} />
              {n.label.split(" ")[0] === "Contratação" ? "Contratação" : n.label.split(" ")[0] === "Quadro" ? "Vagas" : "Transporte"}
            </Link>
          );
        })}
      </nav>
      <main className="pb-20 md:pb-0 md:pl-[68px] lg:pl-[232px]">
        <div className="mx-auto max-w-[1360px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">{children}</div>
      </main>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] text-ink-3">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
