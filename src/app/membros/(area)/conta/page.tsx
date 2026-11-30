import { ShieldAlert } from "lucide-react";
import { getMembroSession } from "@/lib/membros/server";
import { MembrosSenhaForm } from "@/components/membros/MembrosSenhaForm";

export default async function MembrosContaPage() {
  const session = (await getMembroSession())!;
  const aluno = session.aluno;
  const desde = aluno?.created_at
    ? new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric", timeZone: "America/Fortaleza" }).format(new Date(aluno.created_at))
    : "—";

  return (
    <div className="mx-auto max-w-3xl pt-10 sm:pt-14">
      <p className="mb-eyebrow">Minha conta</p>
      <h1 className="mb-display mt-3 text-[2.8rem] leading-none text-white sm:text-[3.4rem]">{aluno?.nome ?? "Administrador"}</h1>

      {aluno && !aluno.senha_alterada_em && (
        <div className="mt-8 flex items-start gap-3 rounded-2xl border border-amber-300/20 bg-amber-400/[0.06] p-4 text-sm text-amber-100/90">
          <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber-300" />
          <p>Você ainda está usando a senha que recebeu da equipe. Crie uma senha só sua abaixo.</p>
        </div>
      )}

      <div className="mt-8 grid gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
        <section className="mb-card h-fit p-6">
          <p className="mb-eyebrow !text-[10px]">E-mail de acesso</p>
          <p className="mt-1.5 break-all text-sm text-white">{session.email}</p>
          <p className="mb-eyebrow mt-6 !text-[10px]">Membro desde</p>
          <p className="mt-1.5 text-sm text-white">{desde}</p>
        </section>
        <section className="mb-card p-6 sm:p-7">
          <h2 className="text-[15px] font-semibold text-white">Trocar senha</h2>
          <p className="mb-6 mt-1 text-sm text-[var(--mb-steel)]">Depois de trocar, use a nova senha nos próximos acessos.</p>
          <MembrosSenhaForm preview={session.preview} />
        </section>
      </div>
    </div>
  );
}
