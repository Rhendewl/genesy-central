"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, LayoutTemplate, Play, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { brl, calcularInvestimento, diagnosticar, PREMISSAS_PADRAO, STATUS_ROTULO, statusDaNota } from "@/lib/apresentacoes/calc";
import type { ApDados, ApModelo, ApPremissas, Apresentacao } from "@/lib/apresentacoes/types";
import { apApi } from "./api";
import { FichaModal, type FichaModo } from "./FichaModal";

const COR = { crit: "#e5806f", warn: "#d8b46a", ok: "#8fc9a9", none: "var(--muted-foreground)" } as const;

function quando(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

export function ApresentacoesLista() {
  const router = useRouter();
  const [lista, setLista] = useState<Apresentacao[] | null>(null);
  const [premissas, setPremissas] = useState<ApPremissas>(PREMISSAS_PADRAO);
  const [erro, setErro] = useState<string | null>(null);
  const [ficha, setFicha] = useState<FichaModo | null>(null);
  const [excluir, setExcluir] = useState<Apresentacao | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const [r, m] = await Promise.all([apApi<{ apresentacoes: Apresentacao[] }>(""), apApi<{ modelo: ApModelo }>("/modelo")]);
      setLista(r.apresentacoes);
      setPremissas(m.modelo.premissas);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function criar(dados: ApDados, prem: ApPremissas | null) {
    if (prem) await apApi("/modelo", "PUT", { premissas: prem });
    if (ficha === "premissas") {
      if (prem) setPremissas(prem);
      setFicha(null);
      toast.success("Premissas salvas");
      return;
    }
    const r = await apApi<{ apresentacao: Apresentacao }>("", "POST", { dados });
    setFicha(null);
    router.push(`/apresentacoes/${r.apresentacao.id}`);
  }

  async function duplicar(ap: Apresentacao) {
    try {
      await apApi("", "POST", { duplicar: ap.id });
      toast.success("Apresentação duplicada");
      void carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível duplicar");
    }
  }

  async function confirmarExclusao() {
    if (!excluir) return;
    setOcupado(true);
    try {
      await apApi(`/${excluir.id}`, "DELETE");
      setLista((l) => (l ?? []).filter((x) => x.id !== excluir.id));
      setExcluir(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="dashboard-geral-bg">
      <div className="mx-auto max-w-6xl space-y-6 px-4 pb-28 sm:px-6">
        <div className="-mx-4 sm:-mx-6">
          <Header
            title="Apresentações"
            subtitle="Apresentação da Genesy com diagnóstico ao vivo e proposta para cada cliente"
            actions={
              <>
                <Button variant="outline" size="sm" icon={<SlidersHorizontal />} onClick={() => setFicha("premissas")}>
                  <span className="hidden sm:inline">Premissas</span>
                </Button>
                <Link href="/apresentacoes/modelo">
                  <Button variant="outline" size="sm" icon={<LayoutTemplate />}>
                    Editar modelo
                  </Button>
                </Link>
                <Button size="sm" icon={<Plus />} onClick={() => setFicha("novo")}>
                  Nova apresentação
                </Button>
              </>
            }
          />
        </div>

        {erro ? (
          <div className="lc-card p-8 text-center text-sm text-[var(--muted-foreground)]">
            {erro}
            <p className="mt-2 text-xs">Se as tabelas ainda não existem, rode o SQL de apresentações no Supabase.</p>
          </div>
        ) : !lista ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="lc-card h-48 animate-pulse" />
            ))}
          </div>
        ) : lista.length === 0 ? (
          <div className="lc-card p-10 text-center">
            <p className="text-sm text-[var(--text-title)]">Nenhuma apresentação ainda.</p>
            <p className="mt-1 text-xs text-[var(--muted-foreground)]">Cada apresentação nasce do modelo. Ajuste o modelo uma vez e crie uma por cliente.</p>
            <div className="mt-5 flex justify-center gap-2">
              <Link href="/apresentacoes/modelo">
                <Button variant="outline" size="sm" icon={<LayoutTemplate />}>
                  Ver o modelo
                </Button>
              </Link>
              <Button size="sm" icon={<Plus />} onClick={() => setFicha("novo")}>
                Nova apresentação
              </Button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {lista.map((ap) => {
              const r = diagnosticar(ap.diag, premissas);
              const st = statusDaNota(r.nota);
              const inv = calcularInvestimento(ap.dados);
              return (
                <article key={ap.id} className="lc-card flex flex-col gap-4 p-5">
                  <div className="flex items-start gap-3">
                    {ap.dados.logo ? (
                      <img src={ap.dados.logo} alt="" className="h-10 w-10 shrink-0 rounded-xl bg-[var(--hover)] object-contain p-1" />
                    ) : (
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--hover)] text-sm font-semibold">
                        {(ap.cliente || "?").slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-semibold text-[var(--text-title)]">{ap.cliente}</h3>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {ap.dados.tipo} · atualizada em {quando(ap.updated_at)}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-full border border-[var(--border)] px-2.5 py-1" style={{ color: COR[st] }}>
                      {r.nota === null ? "Diagnóstico não feito" : `Nota ${r.nota} · ${STATUS_ROTULO[st]}`}
                    </span>
                    {r.perdaMes !== null && (
                      <span className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[var(--muted-foreground)]">{brl(r.perdaMes)}/mês na mesa</span>
                    )}
                    {inv.mensal > 0 && <span className="rounded-full border border-[var(--border)] px-2.5 py-1 text-[var(--muted-foreground)]">{brl(inv.mensal)}/mês</span>}
                  </div>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <Link href={`/apresentacoes/${ap.id}`}>
                      <Button size="sm" icon={<Play />}>
                        Apresentar
                      </Button>
                    </Link>
                    <Button variant="outline" size="sm" icon={<Copy />} onClick={() => void duplicar(ap)}>
                      Duplicar
                    </Button>
                    <Button variant="ghost" size="sm" icon={<Trash2 />} onClick={() => setExcluir(ap)} aria-label={`Excluir ${ap.cliente}`} />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <FichaModal open={!!ficha} modo={ficha ?? "novo"} premissas={premissas} onClose={() => setFicha(null)} onSalvar={criar} />
      <ConfirmActionModal
        open={!!excluir}
        title="Excluir apresentação?"
        description={`A apresentação de ${excluir?.cliente ?? ""}, com o diagnóstico e as edições, será apagada e não dá para desfazer.`}
        loading={ocupado}
        onCancel={() => setExcluir(null)}
        onConfirm={confirmarExclusao}
      />
    </div>
  );
}
