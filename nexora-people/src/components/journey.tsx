"use client";
import dynamic from "next/dynamic";
import { Bus, Footprints, Info } from "lucide-react";
import type { CommutePlan, DirectionResult } from "@/lib/transit/planner";
import type { Journey } from "@/lib/transit/raptor";
import { brl, secTime } from "@/lib/format";
import { Badge, cx, Notice } from "./ui";

export const RouteMap = dynamic(() => import("./route-map"), { ssr: false, loading: () => <div className="h-[260px] animate-pulse rounded-lg bg-info-50" /> });

export function CardBadge({ card }: { card: string }) {
  return <Badge tone={card === "OTIMO" ? "warn" : "primary"}>{card === "OTIMO" ? "ÓTIMO" : "BHBus"}</Badge>;
}

export function JourneyTimeline({ j, fare }: { j: Journey; fare?: DirectionResult["fare"] }) {
  let rideIdx = 0;
  return (
    <ol className="relative space-y-0">
      {j.legs.map((l, i) => {
        const item = l.kind === "ride" ? fare?.items[rideIdx++] : undefined;
        return (
          <li key={i} className="relative flex gap-3 pb-3 last:pb-0">
            <div className="flex flex-col items-center">
              <div className={cx("grid size-6 shrink-0 place-items-center rounded-full", l.kind === "ride" ? "bg-primary text-white" : "bg-info-50 text-ink-3")}>
                {l.kind === "ride" ? <Bus className="size-3.5" /> : <Footprints className="size-3.5" />}
              </div>
              {i < j.legs.length - 1 && <div className={cx("mt-1 w-px flex-1", l.kind === "ride" ? "bg-primary/40" : "border-l border-dashed border-line-strong")} />}
            </div>
            <div className="min-w-0 flex-1 pt-0.5 text-[12.5px]">
              {l.kind === "walk" ? (
                <div className="text-ink-2"><span className="num font-medium text-ink">{secTime(l.dep)}</span> · Caminhada de {l.meters} m (~{Math.max(1, Math.round(l.seconds / 60))} min) até {l.toName}</div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="num font-medium">{secTime(l.dep)}</span>
                    <span className="rounded px-1.5 py-px text-[12px] font-semibold text-white" style={{ background: `#${l.color || "2563EB"}` }}>{l.route}</span>
                    <span className="truncate text-ink-2">{l.routeLong}</span>
                    <CardBadge card={l.card} />
                    {item && <span className="num ml-auto text-ink-2">{item.integrated ? "Integração · " : ""}{brl(item.cents)}</span>}
                  </div>
                  <div className="mt-0.5 text-ink-3">Embarque: {l.fromName} → Desembarque: {l.toName} ({secTime(l.arr)}, {l.stopsCount} paradas) · {l.agency}</div>
                </>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

const dirLabel = { ok: "Dentro da política", incompatible: "Fora da política", no_route: "Sem trajeto validado" };

export function DirectionBlock({ title, d }: { title: string; d: DirectionResult }) {
  const j = d.journey ?? d.bestOutsidePolicy?.journey;
  return (
    <div className="rounded-lg border border-line">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <span className="text-[12.5px] font-semibold">{title}</span>
        <Badge tone={d.status === "ok" ? "ok" : d.status === "incompatible" ? "bad" : "warn"}>{dirLabel[d.status]}</Badge>
        {j && <span className="num text-[12px] text-ink-3">{secTime(j.dep)} → {secTime(j.arr)} · {Math.round((j.arr - j.dep) / 60)} min · {j.boardings} embarque(s)</span>}
        {d.fare && <span className="num ml-auto text-[12.5px] font-medium">{brl(d.fare.cents)}</span>}
      </div>
      <div className="px-3 py-3">
        {!d.journey && d.bestOutsidePolicy && <p className="mb-2 text-[12px] text-bad">{d.check.reason}. Melhor trajeto existente (informativo):</p>}
        {j ? <JourneyTimeline j={j} fare={d.fare} /> : <p className="text-[12.5px] text-ink-3">{d.check.reason}</p>}
        {d.fare && d.fare.boardings !== d.fare.chargedFares && <p className="mt-2 text-[11.5px] text-ink-3">{d.fare.boardings} embarques · {d.fare.chargedFares} tarifa(s) cobrada(s) após integração</p>}
      </div>
    </div>
  );
}

export function PlanDetail({ plan, showMap = true }: { plan: CommutePlan; showMap?: boolean }) {
  return (
    <div className="space-y-3">
      {showMap && <RouteMap plan={plan} />}
      <div className="grid gap-3 lg:grid-cols-2">
        <DirectionBlock title="Ida" d={plan.outbound} />
        <DirectionBlock title="Volta" d={plan.inbound} />
      </div>
      {plan.pending.length > 0 && (
        <Notice tone="warn" title="Valores a confirmar">
          <ul className="list-disc pl-4">{plan.pending.map((p) => <li key={p}>{p}</li>)}</ul>
        </Notice>
      )}
      <p className="flex items-start gap-1.5 text-[11.5px] text-ink-3">
        <Info className="mt-px size-3.5 shrink-0" />
        Fonte: GTFS oficial {plan.source.feeds.map((f) => `${f.feedId} v${f.version}`).join(", ")} · dia útil · calculado em {new Date(plan.source.computedAt).toLocaleString("pt-BR")}.
        Trechos a pé são estimados pela distância com fator de sinuosidade.
      </p>
    </div>
  );
}
