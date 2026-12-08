"use client";

import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { BookOpen, ExternalLink, Eye, Settings2, Users } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { DEFAULT_MEMBRO_CONFIG } from "@/lib/membros/types";
import { FormacoesGrid } from "./FormacoesGrid";
import { AlunosTab } from "./AlunosTab";
import { ConfigTab } from "./ConfigTab";
import { useConteudoAdmin } from "./useConteudo";

type Aba = "formacoes" | "alunos" | "config";

const ABAS: { key: Aba; label: string; icon: typeof BookOpen }[] = [
  { key: "formacoes", label: "Formações", icon: BookOpen },
  { key: "alunos", label: "Alunos", icon: Users },
  { key: "config", label: "Configurações", icon: Settings2 },
];

export function AreaMembrosAdmin() {
  const [aba, setAba] = useState<Aba>("formacoes");
  const { dados, erro, carregar } = useConteudoAdmin();

  // Permite abrir direto numa aba: /area-de-membros?aba=alunos
  useEffect(() => {
    const inicial = new URLSearchParams(window.location.search).get("aba");
    if (inicial === "alunos" || inicial === "config") setAba(inicial);
  }, []);

  function trocarAba(nova: Aba) {
    setAba(nova);
    const url = new URL(window.location.href);
    if (nova === "formacoes") url.searchParams.delete("aba");
    else url.searchParams.set("aba", nova);
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="dashboard-geral-bg">
      <div className="mx-auto max-w-6xl space-y-6 px-4 pb-28 sm:px-6">
        <div className="-mx-4 sm:-mx-6">
        <Header
          title="Área de membros"
          subtitle="Formações, aulas e acessos dos alunos em membros.genesycompany.com"
          actions={
            <>
              <a href="/membros" target="_blank" rel="noreferrer">
                <Button variant="outline" size="sm" icon={<Eye />}>Ver como aluno</Button>
              </a>
              <a href="https://membros.genesycompany.com" target="_blank" rel="noreferrer" className="hidden sm:block">
                <Button variant="outline" size="sm" icon={<ExternalLink />}>Abrir área</Button>
              </a>
            </>
          }
        />
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-[var(--border)]">
          {ABAS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => trocarAba(key)}
              className={`-mb-px flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm transition ${aba === key ? "lc-aba-linha" : ""}`}
              style={{
                borderColor: "transparent",
                color: aba === key ? "var(--text-title)" : "var(--muted-foreground)",
              }}
            >
              {aba === key && <motion.span layoutId="membros-aba" aria-hidden="true" className="lc-linha-luz" transition={{ type: "spring", stiffness: 420, damping: 36, mass: 0.9 }} />}
              <Icon size={15} />
              {label}
              {key === "formacoes" && dados ? <span className="rounded-full bg-[var(--hover)] px-1.5 text-[11px] tabular-nums">{dados.cursos.length}</span> : null}
              {key === "alunos" && dados ? <span className="rounded-full bg-[var(--hover)] px-1.5 text-[11px] tabular-nums">{dados.totalAlunos}</span> : null}
            </button>
          ))}
        </div>

        {!dados ? (
          erro ? (
            <div className="lc-card p-8 text-center text-sm text-[var(--muted-foreground)]">
              {erro}
              <p className="mt-2 text-xs">Se as tabelas ainda não existem, rode o SQL da área de membros no Supabase.</p>
            </div>
          ) : (
            <div className="lc-card h-72 animate-pulse" />
          )
        ) : aba === "formacoes" ? (
          <FormacoesGrid cursos={dados.cursos} alunosPorCurso={dados.alunosPorCurso} />
        ) : aba === "alunos" ? (
          <AlunosTab cursos={dados.cursos} />
        ) : (
          <ConfigTab config={dados.config ?? DEFAULT_MEMBRO_CONFIG} onChanged={carregar} />
        )}
      </div>
    </div>
  );
}
