"use client";
import { useActionState } from "react";
import { AlertTriangle } from "lucide-react";
import { loginAction } from "@/app/actions";
import { Spinner } from "@/components/ui";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, {});
  return (
    <form action={action} className="mt-7 space-y-4">
      <label className="block"><span className="label">E-mail</span><input className="input h-10" name="email" type="email" autoComplete="username" required autoFocus /></label>
      <label className="block"><span className="label">Senha</span><input className="input h-10" name="password" type="password" autoComplete="current-password" required /></label>
      {state?.error && <p role="alert" className="flex items-center gap-2 rounded-lg bg-bad-50 px-3 py-2 text-[12.5px] text-bad"><AlertTriangle className="size-4" />{state.error}</p>}
      <button className="btn-primary h-10 w-full" disabled={pending}>{pending && <Spinner />} Entrar</button>
    </form>
  );
}
