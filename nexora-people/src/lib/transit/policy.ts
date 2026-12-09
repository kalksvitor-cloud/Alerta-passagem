import type { CardType } from "./network";
import type { Journey, RideLeg } from "./raptor";

/** Política de encaminhamento configurável (interpretação inicial — sujeita à confirmação do cliente). */
export interface VtPolicy {
  maxBhbusPerDirection: number; // 2
  maxOtimoPerDirection: number; // 1
  allowMixedCards: boolean; // false
  maxAccessWalkM: number; // caminhada máxima até o ponto (estimada)
  maxWalkOnlyM: number; // trajeto todo a pé considerado aceitável
  arriveBeforeShiftMin: number; // chegar com antecedência
  maxSearchWindowMin: number; // janela de busca antes do turno / após saída
}
export const DEFAULT_POLICY: VtPolicy = {
  maxBhbusPerDirection: 2,
  maxOtimoPerDirection: 1,
  allowMixedCards: false,
  maxAccessWalkM: 1000,
  maxWalkOnlyM: 1800,
  arriveBeforeShiftMin: 10,
  maxSearchWindowMin: 150,
};

/** Regra de integração tarifária por cartão. complementCents = null => valor oficial não confirmado. */
export interface IntegrationRule {
  card: CardType;
  windowMin: number;
  maxIntegrations: number;
  complementCents: number | null;
  source: string;
}
export const DEFAULT_INTEGRATION: IntegrationRule[] = [
  {
    card: "BHBUS",
    windowMin: 90,
    maxIntegrations: 1,
    complementCents: null,
    source: "PBH/CKAN matriz-tarifaria: janela de 90 min a partir da 1ª validação (valor do complemento 2026 pendente — Portaria SUMOB 122/2025, Anexo II)",
  },
  { card: "OTIMO", windowMin: 0, maxIntegrations: 0, complementCents: null, source: "Sem fonte oficial aberta — cadastrar manualmente" },
];

export function countBoardings(j: Journey) {
  const rides = j.legs.filter((l): l is RideLeg => l.kind === "ride");
  return {
    bhbus: rides.filter((r) => r.card === "BHBUS").length,
    otimo: rides.filter((r) => r.card === "OTIMO").length,
  };
}

export interface PolicyCheck { ok: boolean; reason: string }

export function checkDirection(j: Journey, p: VtPolicy): PolicyCheck {
  const { bhbus, otimo } = countBoardings(j);
  if (bhbus === 0 && otimo === 0) return { ok: true, reason: "Trajeto a pé" };
  if (bhbus > 0 && otimo > 0 && !p.allowMixedCards) return { ok: false, reason: `BHBus combinado com ÓTIMO (${bhbus}+${otimo}) não é permitido` };
  if (bhbus > p.maxBhbusPerDirection) return { ok: false, reason: `${bhbus} ônibus BHBus por sentido (máximo ${p.maxBhbusPerDirection})` };
  if (otimo > p.maxOtimoPerDirection) return { ok: false, reason: `${otimo} ônibus ÓTIMO por sentido (máximo ${p.maxOtimoPerDirection})` };
  const parts = [bhbus && `${bhbus} BHBus`, otimo && `${otimo} ÓTIMO`].filter(Boolean).join(" + ");
  return { ok: true, reason: `${parts} por sentido — dentro da política` };
}

export interface FareResult {
  boardings: number;
  chargedFares: number; // tarifas efetivamente cobradas após integrações
  cents: number | null; // null => não foi possível calcular (tarifa ausente)
  byCard: Record<CardType, number>;
  pending: string[]; // ressalvas (valores não confirmados)
  items: { route: string; card: CardType; cents: number | null; integrated: boolean }[];
}

/** Calcula a tarifa de um sentido. Valores monetários sempre em centavos inteiros. */
export function fareForJourney(j: Journey, rules: IntegrationRule[] = DEFAULT_INTEGRATION): FareResult {
  const rides = j.legs.filter((l): l is RideLeg => l.kind === "ride");
  const res: FareResult = { boardings: rides.length, chargedFares: 0, cents: 0, byCard: { BHBUS: 0, OTIMO: 0 }, pending: [], items: [] };
  let firstTap: Record<string, number> = {};
  let used: Record<string, number> = {};
  for (const r of rides) {
    const rule = rules.find((x) => x.card === r.card);
    const first = firstTap[r.card];
    const within = rule && first !== undefined && r.dep - first <= rule.windowMin * 60 && (used[r.card] ?? 0) < rule.maxIntegrations;
    let cents: number | null;
    let integrated = false;
    if (within) {
      integrated = true;
      used[r.card] = (used[r.card] ?? 0) + 1;
      if (rule!.complementCents === null) {
        cents = r.fareCents; // teto: cobra tarifa cheia até o complemento oficial ser cadastrado
        res.pending.push(`Integração ${r.card} na linha ${r.route}: complemento oficial não cadastrado — cobrado valor cheio (teto)`);
        res.chargedFares += 1;
      } else {
        cents = Math.min(rule!.complementCents, r.fareCents ?? rule!.complementCents);
        if (cents > 0) res.chargedFares += 1;
      }
    } else {
      cents = r.fareCents;
      res.chargedFares += 1;
      if (first === undefined) firstTap[r.card] = r.dep;
    }
    if (cents === null) res.pending.push(`Linha ${r.route} sem tarifa no GTFS oficial`);
    res.items.push({ route: r.route, card: r.card, cents, integrated });
    if (cents === null || res.cents === null) res.cents = null;
    else res.cents += cents;
    if (cents !== null) res.byCard[r.card] += cents;
  }
  firstTap = {};
  used = {};
  return res;
}
