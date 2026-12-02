"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Copy, FileDown, LayoutTemplate, Play, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { brl, calcularInvestimento, diagnosticar, PREMISSAS_PADRAO, STATUS_ROTULO, statusDaNota } from "@/lib/apresentacoes/calc";
import type { ApDados, ApModelo, ApPremissas, Apresentacao } from "@/lib/apresentacoes/types";
import { apApi } from "./api";
import { FichaModal, type FichaModo } from "./FichaModal";
import "./apresentacoes.css";

const COR = { crit: "#ff4d4f", warn: "#ffb020", ok: "#22d07d", none: "#5d666c" } as const;

function quando(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

function MiniAnel({ nota, cor }: { nota: number | null; cor: string }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid h-11 w-11 place-items-center">
      <svg width="44" height="44" className="-rotate-90">
        <circle cx="22" cy="22" r={r} fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="3.5" />
        <circle
          cx="22"
          cy="22"
          r={r}
          fill="none"
          stroke={cor}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - (nota ?? 0) / 100)}
          style={{ filter: `drop-shadow(0 0 5px ${cor})`, transition: "stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <span className="absolute text-[13px] font-semibold tabular-nums" style={{ color: nota === null ? "#7c878e" : cor }}>
        {nota ?? "—"}
      </span>
    </div>
  );
}

const iconBtn =
  "grid h-8 w-8 place-items-center rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg-soft)] text-[var(--muted-foreground)] backdrop-blur-xl transition hover:-translate-y-px hover:border-white/30 hover:text-[var(--text-title)] disabled:opacity-40";

export function ApresentacoesLista() {
  const router = useRouter();
  const [lista, setLista] = useState<Apresentacao[] | null>(null);
  const [premissas, setPremissas] = useState<ApPremissas>(PREMISSAS_PADRAO);
  const [erro, setErro] = useState<string | null>(null);
  const [ficha, setFicha] = useState<FichaModo | null>(null);
  const [excluir, setExcluir] = useState<Apresentacao | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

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
    setOcupado(ap.id);
    try {
      await apApi("", "POST", { duplicar: ap.id });
      toast.success("Apresentação duplicada");
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível duplicar");
    } finally {
      setOcupado(null);
    }
  }

  async function pdf(ap: Apresentacao) {
    const id = toast.loading("Gerando o PDF…");
    try {
      const { baixarPdfApresentacao } = await import("@/lib/apresentacoes/pdf");
      await baixarPdfApresentacao({ dados: ap.dados, diag: ap.diag, edicoes: ap.edicoes, premissas });
      toast.success("PDF baixado", { id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar o PDF", { id });
    }
  }

  async function confirmarExclusao() {
    if (!excluir) return;
    setOcupado(excluir.id);
    try {
      await apApi(`/${excluir.id}`, "DELETE");
      setLista((l) => (l ?? []).filter((x) => x.id !== excluir.id));
      setExcluir(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir");
    } finally {
      setOcupado(null);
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
                <Button variant="outline" size="medium" signature icon={<SlidersHorizontal />} onClick={() => setFicha("premissas")}>
                  Premissas
                </Button>
                <Button variant="outline" size="medium" signature icon={<LayoutTemplate />} onClick={() => router.push("/apresentacoes/modelo")}>
                  Modelo
                </Button>
                <Button size="medium" signature icon={<Plus />} onClick={() => setFicha("novo")}>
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
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="lc-card aspect-video animate-pulse rounded-3xl" />
            ))}
          </div>
        ) : (
          <div className="grid gap-x-5 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
            {lista.map((ap, i) => {
              const r = diagnosticar(ap.diag, premissas);
              const st = statusDaNota(r.nota);
              const inv = calcularInvestimento(ap.dados);
              return (
                <motion.article
                  key={ap.id}
                  initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
                  animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={{ duration: 0.55, delay: i * 0.06, ease: [0.2, 0.8, 0.2, 1] }}
                  className="group"
                >
                  <Link
                    href={`/apresentacoes/${ap.id}`}
                    className="relative block aspect-video overflow-hidden rounded-3xl border border-[var(--glass-border)] bg-[#06080a] shadow-[0_20px_50px_rgba(0,0,0,.35)] transition duration-500 group-hover:-translate-y-1 group-hover:border-white/25 group-hover:shadow-[0_30px_70px_rgba(0,0,0,.55)]"
                  >
                    <div className="ap-thumb absolute inset-0 transition duration-700 group-hover:scale-[1.035]" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/genesy-logo.svg" alt="" className="absolute left-5 top-5 h-3.5 w-auto opacity-80" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src="/g-cinza.svg" alt="" className="ap-thumb-g absolute -right-6 top-1/2 h-[78%] w-auto -translate-y-1/2 opacity-[.13] transition duration-700 group-hover:opacity-25" />
                    <div className="absolute right-4 top-3.5">
                      <MiniAnel nota={r.nota} cor={COR[st]} />
                    </div>
                    <div className="absolute bottom-5 left-5 right-16">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7c878e]">Plano de vendas</p>
                      <p className="ap-disp mt-1 truncate text-[26px] leading-tight text-white">{ap.cliente}</p>
                    </div>
                    <span className="absolute inset-0 grid place-items-center opacity-0 transition duration-300 group-hover:opacity-100">
                      <span className="grid h-14 w-14 place-items-center rounded-2xl border border-white/40 bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.45)] backdrop-blur-md">
                        <Play size={20} className="translate-x-px" fill="currentColor" />
                      </span>
                    </span>
                  </Link>

                  <div className="mt-3 flex items-start gap-3 px-1">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[var(--text-title)]">{ap.cliente}</p>
                      <p className="mt-0.5 truncate text-xs text-[var(--muted-foreground)]">
                        {ap.dados.tipo} · {quando(ap.updated_at)}
                        {inv.mensal > 0 ? ` · ${brl(inv.mensal)}/mês` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 opacity-80 transition group-hover:opacity-100">
                      <button type="button" className={iconBtn} title="Baixar PDF do diagnóstico e proposta" aria-label="Baixar PDF" onClick={() => void pdf(ap)}>
                        <FileDown size={14} />
                      </button>
                      <button type="button" className={iconBtn} title="Duplicar" aria-label="Duplicar" disabled={ocupado === ap.id} onClick={() => void duplicar(ap)}>
                        <Copy size={14} />
                      </button>
                      <button type="button" className={`${iconBtn} hover:text-rose-400`} title="Excluir" aria-label={`Excluir ${ap.cliente}`} onClick={() => setExcluir(ap)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5 px-1">
                    <span className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold" style={{ color: COR[st], borderColor: `${COR[st]}55`, background: `${COR[st]}14` }}>
                      {r.nota === null ? "Diagnóstico não feito" : `Nota ${r.nota} · ${STATUS_ROTULO[st]}`}
                    </span>
                    {r.perdaMes !== null && (
                      <span className="rounded-full border border-[var(--glass-border)] px-2.5 py-0.5 text-[11px] text-[var(--muted-foreground)]">{brl(r.perdaMes)}/mês na mesa</span>
                    )}
                  </div>
                </motion.article>
              );
            })}

            <motion.button
              type="button"
              onClick={() => setFicha("novo")}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: lista.length * 0.06, ease: [0.2, 0.8, 0.2, 1] }}
              className="group flex aspect-video flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-[var(--glass-border)] text-sm text-[var(--muted-foreground)] transition duration-500 hover:-translate-y-1 hover:border-white/35 hover:bg-white/[.03] hover:text-[var(--text-title)]"
            >
              <span className="grid h-12 w-12 place-items-center rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-soft)] backdrop-blur-xl transition duration-500 group-hover:rotate-90">
                <Plus size={20} />
              </span>
              Nova apresentação
            </motion.button>
          </div>
        )}
      </div>

      <FichaModal open={!!ficha} modo={ficha ?? "novo"} premissas={premissas} onClose={() => setFicha(null)} onSalvar={criar} />
      <ConfirmActionModal
        open={!!excluir}
        title="Excluir apresentação?"
        description={`A apresentação de ${excluir?.cliente ?? ""}, com o diagnóstico e as edições, será apagada e não dá para desfazer.`}
        loading={!!excluir && ocupado === excluir.id}
        onCancel={() => setExcluir(null)}
        onConfirm={confirmarExclusao}
      />
    </div>
  );
}
