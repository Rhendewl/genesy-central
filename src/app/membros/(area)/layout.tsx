import { redirect } from "next/navigation";
import { getMembroSession, getMembrosBase, loadMembroConfig } from "@/lib/membros/server";
import { membrosHref } from "@/lib/membros/host";
import { MembrosTopNav } from "@/components/membros/MembrosTopNav";

export default async function MembrosAreaLayout({ children }: { children: React.ReactNode }) {
  const session = await getMembroSession();
  if (!session) redirect(membrosHref(getMembrosBase(), "/entrar"));
  const config = await loadMembroConfig(session.db, session.ownerId);
  const nome = session.aluno?.nome ?? "Administrador";

  return (
    <>
      {session.preview && (
        <div className="relative z-30 border-b border-white/10 bg-white/[0.04] px-4 py-2 text-center text-xs text-[var(--mb-soft)]">
          Modo visualização do administrador: você vê todas as formações (inclusive rascunhos) e o seu progresso de teste fica só neste navegador.
        </div>
      )}
      <MembrosTopNav
        nomeArea={config.nome_area}
        nomeUsuario={nome}
        linkSuporte={config.link_suporte ?? config.link_comunidade}
        preview={session.preview}
      />
      <main className="relative mx-auto w-full max-w-[1320px] px-5 pb-28 sm:px-10 lg:px-16">{children}</main>
      <footer className="mx-auto flex max-w-[1320px] flex-col items-center justify-between gap-3 border-t border-[var(--mb-line)] px-5 py-10 text-xs text-[var(--mb-muted)] sm:flex-row sm:px-10 lg:px-16">
        <img src="/genesy-logo.svg" alt="Genesy" className="h-4 w-auto opacity-60" draggable={false} />
        <span>Conhecimento que se transforma em resultado.</span>
      </footer>
    </>
  );
}
