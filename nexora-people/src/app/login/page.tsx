import { redirect } from "next/navigation";
import { currentUser, ensureBootstrapAdmin } from "@/lib/auth";
import { LoginForm } from "./form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  await ensureBootstrapAdmin();
  if (await currentUser()) redirect("/vagas");
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-navy p-10 text-white lg:flex">
        <div className="flex items-center gap-2.5">
          <div className="grid size-8 place-items-center rounded-md bg-primary text-[14px] font-bold">N</div>
          <div className="text-[14px] font-semibold tracking-[0.04em]">NEXORA <span className="font-medium text-white/50">PEOPLE</span></div>
        </div>
        <div className="max-w-md">
          <h1 className="text-[30px] font-semibold leading-tight tracking-[-0.02em]">Contratação e transporte da rede em um só lugar.</h1>
          <ul className="mt-6 space-y-3 text-[14px] text-white/70">
            <li>Quadro de vagas dos postos sempre atualizado</li>
            <li>Encaminhamento por trajeto real de transporte público</li>
            <li>Previsão de vale-transporte calculada a partir do trajeto validado</li>
          </ul>
        </div>
        <p className="text-[12px] text-white/40">Dados de transporte: GTFS oficial BHTRANS/SUMOB (CC-BY).</p>
      </section>
      <section className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[360px]">
          <div className="mb-8 lg:hidden"><div className="grid size-9 place-items-center rounded-md bg-primary text-[15px] font-bold text-white">N</div></div>
          <h2 className="text-[22px] font-semibold tracking-[-0.02em]">Entrar</h2>
          <p className="mt-1 text-[13px] text-ink-3">Use o e-mail e a senha fornecidos pelo administrador.</p>
          <LoginForm />
        </div>
      </section>
    </div>
  );
}
