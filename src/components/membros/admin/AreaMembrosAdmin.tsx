"use client";

import { useCallback, useEffect, useState } from "react";
import { BookOpen, ExternalLink, Eye, Settings2, Users } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { DEFAULT_MEMBRO_CONFIG, type MembroConfig, type MembroCurso } from "@/lib/membros/types";
import { adminApi } from "./shared";
import { ConteudoTab } from "./ConteudoTab";
import { AlunosTab } from "./AlunosTab";
import { ConfigTab } from "./ConfigTab";

type Aba = "conteudo" | "alunos" | "config";

interface Conteudo {
  cursos: MembroCurso[];
  totalAlunos: number;
  alunosPorCurso: Record<string, number>;
  config: MembroConfig;
}

const ABAS: { key: Aba; label: string; icon: typeof BookOpen }[] = [
  { key: "conteudo", label: "Conteúdo", icon: BookOpen },
  { key: "alunos", label: "Alunos", icon: Users },
  { key: "config", label: "Configurações", icon: Settings2 },
];

export function AreaMembrosAdmin() {
  const [aba, setAba] = useState<Aba>("conteudo");
  const [dados, setDados] = useState<Conteudo | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setDados(await adminApi<Conteudo>("/conteudo"));
      setErro(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível carregar";
      setErro(message);
      toast.error(message);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return (
    <div className="dashboard-geral-bg">
      <div className="mx-auto max-w-7xl space-y-5 px-4 pb-28 sm:px-6">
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

        <div className="flex gap-1 overflow-x-auto">
          {ABAS.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setAba(key)}
              className="flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2 text-sm transition"
              style={{
                color: aba === key ? "var(--text-title)" : "var(--muted-foreground)",
                background: aba === key ? "var(--hover)" : "transparent",
                boxShadow: aba === key ? "inset 0 0 0 1px var(--border)" : "none",
              }}
            >
              <Icon size={15} />
              {label}
              {key === "alunos" && dados ? <span className="text-xs text-[var(--muted-foreground)]">{dados.totalAlunos}</span> : null}
            </button>
          ))}
        </div>

        <div>
          {!dados ? (
            erro ? (
              <div className="lc-card p-8 text-center text-sm text-[var(--muted-foreground)]">
                {erro}
                <p className="mt-2 text-xs">Se as tabelas ainda não existem, rode o SQL da área de membros no Supabase.</p>
              </div>
            ) : (
              <div className="lc-card h-72 animate-pulse" />
            )
          ) : aba === "conteudo" ? (
            <ConteudoTab cursos={dados.cursos} alunosPorCurso={dados.alunosPorCurso} onChanged={carregar} />
          ) : aba === "alunos" ? (
            <AlunosTab cursos={dados.cursos} />
          ) : (
            <ConfigTab config={dados.config ?? DEFAULT_MEMBRO_CONFIG} onChanged={carregar} />
          )}
        </div>
      </div>
    </div>
  );
}
