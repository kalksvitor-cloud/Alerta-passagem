"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Database, Plus } from "lucide-react";
import type { IntegrationRule, VtPolicy } from "@/lib/transit/policy";
import type { VtSettings } from "@/lib/services/settings";
import { createUserAction, saveSettingsAction, toggleUserAction } from "@/app/actions";
import { PageHeader } from "./shell";
import { Badge, Field, Modal, Notice, Spinner, useAction } from "./ui";

type Feed = { feedId: string; cardType: string; sourceUrl: string | null; feedVersion: string | null; feedPublisher: string | null; builtAt: string; routes: number; noFare: number };

function Section({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="card grid gap-5 p-5 lg:grid-cols-[260px_1fr]">
      <div><h2 className="text-[14px] font-semibold">{title}</h2>{desc && <p className="mt-1 text-[12.5px] leading-relaxed text-ink-3">{desc}</p>}</div>
      <div>{children}</div>
    </section>
  );
}

export function SettingsClient({ me, policy, rules, vt, users, feeds, log }: { me: number; policy: VtPolicy; rules: IntegrationRule[]; vt: VtSettings; users: { id: number; email: string; name: string; role: string; active: boolean }[]; feeds: Feed[]; log: { at: string; action: string; entity: string; entity_id: number | null; user_name: string | null }[] }) {
  const router = useRouter();
  const [p, setP] = useState(policy);
  const [rs, setRs] = useState(rules);
  const [v, setV] = useState(vt);
  const [newUser, setNewUser] = useState(false);
  const { run, pending } = useAction();
  const num = (x: string) => (x === "" ? 0 : Number(x));
  const save = async (key: "policy" | "integration" | "vt", value: unknown) => { if (await run(() => saveSettingsAction(key, value as VtPolicy), "Configuração salva")) router.refresh(); };

  return (
    <>
      <PageHeader title="Configurações" subtitle="Regras de encaminhamento, tarifas, usuários e fontes de dados" />
      <div className="space-y-5">
        <Section title="Política de vale-transporte" desc="Interpretação inicial sujeita à confirmação do cliente. Validada separadamente para ida e volta. Não limita direitos legais do funcionário.">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Máx. BHBus por sentido"><input className="input" type="number" min={0} max={4} value={p.maxBhbusPerDirection} onChange={(e) => setP({ ...p, maxBhbusPerDirection: num(e.target.value) })} /></Field>
            <Field label="Máx. ÓTIMO por sentido"><input className="input" type="number" min={0} max={4} value={p.maxOtimoPerDirection} onChange={(e) => setP({ ...p, maxOtimoPerDirection: num(e.target.value) })} /></Field>
            <Field label="Combinar BHBus + ÓTIMO"><select className="input" value={p.allowMixedCards ? "1" : "0"} onChange={(e) => setP({ ...p, allowMixedCards: e.target.value === "1" })}><option value="0">Não permitido</option><option value="1">Permitido</option></select></Field>
            <Field label="Caminhada máx. até o ponto (m)"><input className="input" type="number" value={p.maxAccessWalkM} onChange={(e) => setP({ ...p, maxAccessWalkM: num(e.target.value) })} /></Field>
            <Field label="Trajeto a pé aceitável (m)"><input className="input" type="number" value={p.maxWalkOnlyM} onChange={(e) => setP({ ...p, maxWalkOnlyM: num(e.target.value) })} /></Field>
            <Field label="Chegar antes do turno (min)"><input className="input" type="number" value={p.arriveBeforeShiftMin} onChange={(e) => setP({ ...p, arriveBeforeShiftMin: num(e.target.value) })} /></Field>
            <Field label="Janela de busca (min)" hint="Tempo máximo de espera/viagem considerado."><input className="input" type="number" value={p.maxSearchWindowMin} onChange={(e) => setP({ ...p, maxSearchWindowMin: num(e.target.value) })} /></Field>
          </div>
          <div className="mt-4 flex justify-end"><button className="btn-primary" disabled={pending} onClick={() => save("policy", p)}>Salvar política</button></div>
        </Section>

        <Section title="Integrações tarifárias" desc="Diferencia embarques de tarifas efetivamente cobradas. Enquanto o complemento oficial não for cadastrado, a integração é cobrada pelo valor cheio (teto) e sinalizada.">
          <div className="space-y-3">
            {rs.map((r, i) => (
              <div key={r.card} className="grid gap-3 rounded-lg border border-line p-3 sm:grid-cols-4">
                <div className="sm:col-span-4"><Badge tone={r.card === "OTIMO" ? "warn" : "primary"}>{r.card === "OTIMO" ? "ÓTIMO" : "BHBus"}</Badge></div>
                <Field label="Janela (min)"><input className="input" type="number" value={r.windowMin} onChange={(e) => setRs(rs.map((x, j) => (j === i ? { ...x, windowMin: num(e.target.value) } : x)))} /></Field>
                <Field label="Integrações por sentido"><input className="input" type="number" value={r.maxIntegrations} onChange={(e) => setRs(rs.map((x, j) => (j === i ? { ...x, maxIntegrations: num(e.target.value) } : x)))} /></Field>
                <Field label="Complemento (R$)" hint="Vazio = não confirmado"><input className="input" inputMode="decimal" value={r.complementCents == null ? "" : (r.complementCents / 100).toFixed(2).replace(".", ",")}
                  onChange={(e) => { const t = e.target.value.trim(); setRs(rs.map((x, j) => (j === i ? { ...x, complementCents: t === "" ? null : Math.round(Number(t.replace(",", ".")) * 100) } : x))); }} /></Field>
                <Field label="Fonte / norma"><input className="input" value={r.source} onChange={(e) => setRs(rs.map((x, j) => (j === i ? { ...x, source: e.target.value } : x)))} /></Field>
              </div>
            ))}
          </div>
          <div className="mt-4 flex justify-end"><button className="btn-primary" disabled={pending} onClick={() => save("integration", rs)}>Salvar integrações</button></div>
        </Section>

        <Section title="Cálculo mensal e privacidade" desc="Gratuidade dominical e retenção de dados pessoais após desligamento (LGPD).">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Domingos e feriados gratuitos (BHBus)" hint={v.sundayFreeSource}><select className="input" value={v.sundayFreeBhbus ? "1" : "0"} onChange={(e) => setV({ ...v, sundayFreeBhbus: e.target.value === "1" })}><option value="0">Não considerar</option><option value="1">Descontar domingos</option></select></Field>
            <Field label="Retenção após desligamento (dias)"><input className="input" type="number" value={v.retentionDays} onChange={(e) => setV({ ...v, retentionDays: num(e.target.value) })} /></Field>
          </div>
          <div className="mt-4 flex justify-end"><button className="btn-primary" disabled={pending} onClick={() => save("vt", v)}>Salvar</button></div>
        </Section>

        <Section title="Fontes de transporte" desc="Dados oficiais importados. Atualize com: npm run transit:update (baixa o GTFS da BHTRANS e reconstrói o índice).">
          {!feeds.length ? <Notice tone="bad">Nenhuma rede importada. Execute npm run transit:update.</Notice> : (
            <div className="overflow-x-auto rounded-lg border border-line"><table className="dtable">
              <thead><tr><th>Feed</th><th>Cartão</th><th>Versão</th><th>Linhas</th><th>Importado em</th></tr></thead>
              <tbody>{feeds.map((f) => (
                <tr key={f.feedId}>
                  <td><div className="flex items-center gap-2 font-medium"><Database className="size-3.5 text-ink-3" />{f.feedId}</div><div className="max-w-[260px] truncate text-[11.5px] text-ink-3" title={f.sourceUrl ?? ""}>{f.feedPublisher} · {f.sourceUrl}</div></td>
                  <td>{f.cardType === "OTIMO" ? "ÓTIMO" : "BHBus"}</td>
                  <td className="num">{f.feedVersion}</td>
                  <td className="num">{f.routes}{f.noFare > 0 && <div className="text-[11.5px] text-warn">{f.noFare} sem tarifa no GTFS</div>}</td>
                  <td className="num">{new Date(f.builtAt).toLocaleString("pt-BR")}</td>
                </tr>
              ))}</tbody></table></div>
          )}
          {!feeds.some((f) => f.cardType === "OTIMO") && <div className="mt-3"><Notice tone="warn" title="Sem dados metropolitanos (ÓTIMO)">Não há GTFS oficial aberto das linhas metropolitanas. Trajetos que dependem delas ficam em revisão manual assistida. Se o cliente ou a Seinfra fornecer um GTFS, importe com: npm run transit:import -- arquivo.zip otimo OTIMO</Notice></div>}
        </Section>

        <Section title="Usuários" desc="Administrador: tudo. RH: operações de quadro, contratação e VT. Financeiro/consulta: leitura e exportação, sem dados pessoais.">
          <div className="overflow-x-auto rounded-lg border border-line"><table className="dtable">
            <thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Situação</th><th aria-label="Ações" /></tr></thead>
            <tbody>{users.map((u) => (
              <tr key={u.id}>
                <td className="font-medium">{u.name}</td><td className="text-ink-2">{u.email}</td>
                <td>{{ admin: "Administrador", rh: "RH", financeiro: "Financeiro / consulta" }[u.role]}</td>
                <td><Badge tone={u.active ? "ok" : "neutral"}>{u.active ? "Ativo" : "Inativo"}</Badge></td>
                <td className="text-right">{u.id !== me && <button className="btn-ghost btn-sm" onClick={async () => { if (await run(() => toggleUserAction(u.id, !u.active), u.active ? "Usuário desativado" : "Usuário reativado")) router.refresh(); }}>{u.active ? "Desativar" : "Reativar"}</button>}</td>
              </tr>
            ))}</tbody></table></div>
          <div className="mt-3 flex justify-end"><button className="btn-secondary" onClick={() => setNewUser(true)}><Plus className="size-4" />Novo usuário</button></div>
        </Section>

        <Section title="Histórico de alterações" desc="Últimas 40 operações. O histórico registra quem fez o quê, sem endereços ou telefones.">
          <div className="max-h-[320px] overflow-y-auto rounded-lg border border-line"><table className="dtable">
            <thead><tr><th>Quando</th><th>Usuário</th><th>Ação</th><th>Registro</th></tr></thead>
            <tbody>{log.map((l, i) => <tr key={i}><td className="num text-ink-2">{new Date(l.at).toLocaleString("pt-BR")}</td><td>{l.user_name ?? "Sistema"}</td><td className="font-mono text-[12px]">{l.action}</td><td className="text-ink-3">{l.entity} {l.entity_id ?? ""}</td></tr>)}</tbody>
          </table></div>
        </Section>
      </div>
      {newUser && <NewUserModal onClose={() => setNewUser(false)} onDone={() => { setNewUser(false); router.refresh(); }} />}
    </>
  );
}

function NewUserModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ name: "", email: "", role: "rh" as "rh" | "admin" | "financeiro", password: "" });
  const { run, pending } = useAction();
  return (
    <Modal open onClose={onClose} title="Novo usuário" footer={<><button className="btn-secondary" onClick={onClose}>Cancelar</button>
      <button className="btn-primary" disabled={pending} onClick={async () => { if (await run(() => createUserAction(f), "Usuário criado")) onDone(); }}>{pending && <Spinner />}Criar</button></>}>
      <div className="grid gap-3">
        <Field label="Nome"><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="E-mail"><input className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Perfil"><select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as "rh" })}><option value="rh">RH</option><option value="financeiro">Financeiro / consulta</option><option value="admin">Administrador</option></select></Field>
        <Field label="Senha inicial" hint="Mínimo 10 caracteres, com letras e números. Compartilhe por canal seguro."><input className="input" type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
