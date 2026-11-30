import { redirect } from "next/navigation";
import { getMembroSession, getMembrosBase } from "@/lib/membros/server";
import { membrosHref } from "@/lib/membros/host";
import { MembrosLoginForm } from "@/components/membros/MembrosLoginForm";

export default async function MembrosEntrarPage() {
  const session = await getMembroSession();
  if (session) redirect(membrosHref(getMembrosBase(), "/"));

  return (
    <div className="flex min-h-dvh items-center justify-center px-5 py-16">
      <div className="mb-rise w-full max-w-[420px]">
        <div className="mb-10 flex flex-col items-center text-center">
          <img src="/genesy-logo.svg" alt="Genesy" className="h-6 w-auto opacity-90" draggable={false} />
          <span className="mb-eyebrow mt-6 flex items-center gap-3">
            <span className="h-px w-6 bg-[var(--mb-steel)]" /> Área de membros <span className="h-px w-6 bg-[var(--mb-steel)]" />
          </span>
          <h1 className="mb-display mt-4 text-[2.6rem] leading-[1.02] text-white">Bem-vindo de volta.</h1>
          <p className="mt-3 text-sm text-[var(--mb-steel)]">Entre com o e-mail e a senha que você recebeu.</p>
        </div>
        <div className="mb-card mb-card-glow p-6 sm:p-7">
          <MembrosLoginForm />
        </div>
        <p className="mt-6 text-center text-xs text-[var(--mb-muted)]">
          Esqueceu a senha? Fale com o suporte da Genesy para receber uma nova.
        </p>
      </div>
    </div>
  );
}
