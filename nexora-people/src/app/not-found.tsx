import Link from "next/link";
export default function NotFound() {
  return <div className="grid min-h-screen place-items-center text-center"><div><p className="text-[15px] font-medium">Página não encontrada</p><Link className="btn-secondary mt-4" href="/vagas">Voltar ao quadro de vagas</Link></div></div>;
}
