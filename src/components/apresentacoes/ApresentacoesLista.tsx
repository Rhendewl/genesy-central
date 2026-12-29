"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Building2, Copy, FileDown, Link2, MessagesSquare, Pencil, Play, Plus, Presentation, SlidersHorizontal, Trash2, Waves, X } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { alinhamento, brl, calcularInvestimento, DADOS_VAZIOS, deckDe, diagnosticar, PREMISSAS_PADRAO, STATUS_ROTULO, statusDaNota } from "@/lib/apresentacoes/calc";
import type { ApDados, ApModelo, ApPremissas, Apresentacao } from "@/lib/apresentacoes/types";
import { apApi, copiarLink } from "./api";
import { AlinhamentoModal, type AlinhamentoSalvar } from "./AlinhamentoModal";
import { FichaModal, type FichaMidias, type FichaModo } from "./FichaModal";
import { InstitucionalModal, type InstitucionalExtra } from "./InstitucionalModal";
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
  const [escolherTipo, setEscolherTipo] = useState(false);
  const [novoAlinhamento, setNovoAlinhamento] = useState(false);
  const [novoInstitucional, setNovoInstitucional] = useState<false | "institucional" | "mova">(false);
  const [excluir, setExcluir] = useState<Apresentacao | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [modelos, setModelos] = useState<ApModelo[]>([]);
  const [modeloModal, setModeloModal] = useState<{ modelo: ApModelo | null } | null>(null);
  const [excluirModelo, setExcluirModelo] = useState<ApModelo | null>(null);

  const carregar = useCallback(async () => {
    try {
      const [r, m] = await Promise.all([apApi<{ apresentacoes: Apresentacao[] }>(""), apApi<{ premissas: ApPremissas; modelos: ApModelo[] }>("/modelo")]);
      setLista(r.apresentacoes);
      setPremissas(m.premissas);
      setModelos(m.modelos);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function criar(dados: ApDados, prem: ApPremissas | null, midias: FichaMidias | null) {
    if (prem) await apApi("/modelo", "PUT", { premissas: prem });
    if (ficha === "premissas") {
      if (prem) setPremissas(prem);
      setFicha(null);
      toast.success("Premissas salvas");
      return;
    }
    const r = await apApi<{ apresentacao: Apresentacao }>("", "POST", { dados, modeloId: dados.modeloId, midias: midias ?? undefined });
    setFicha(null);
    router.push(`/apresentacoes/${r.apresentacao.id}`);
  }

  async function criarAlinhamento(r: AlinhamentoSalvar) {
    const resp = await apApi<{ apresentacao: Apresentacao }>("", "POST", { dados: r.dados, modeloId: r.dados.modeloId, diag: r.diag, textos: r.textos });
    setNovoAlinhamento(false);
    router.push(`/apresentacoes/${resp.apresentacao.id}`);
  }

  async function criarInstitucional(nome: string, extra: InstitucionalExtra) {
    const deck = novoInstitucional || "institucional";
    const modelo = modelos.find((m) => m.deck === deck);
    const resp = await apApi<{ apresentacao: Apresentacao }>("", "POST", {
      dados: { ...DADOS_VAZIOS, cliente: nome, decisor: nome, instagram: extra.instagram, modeloId: modelo?.id ?? null },
      modeloId: modelo?.id,
      // Fotos do Instagram para a espiral da capa (3 ou mais; com menos, fica o G da Genesy).
      ...(extra.capa?.length ? { midias: { capa: extra.capa } } : {}),
    });
    setNovoInstitucional(false);
    router.push(`/apresentacoes/${resp.apresentacao.id}`);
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
      const entrada = { dados: ap.dados, diag: ap.diag, edicoes: ap.edicoes, premissas };
      if (deckDe(ap.edicoes) === "alinhamento") {
        const { baixarPdfAlinhamento } = await import("@/lib/apresentacoes/pdf-alinhamento");
        await baixarPdfAlinhamento(entrada);
      } else {
        const { baixarPdfApresentacao } = await import("@/lib/apresentacoes/pdf");
        await baixarPdfApresentacao(entrada);
      }
      toast.success("PDF baixado", { id });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar o PDF", { id });
    }
  }

  async function salvarModelo(nome: string, social: boolean, copiarDe: string | null) {
    const atual = modeloModal?.modelo;
    if (atual) {
      const r = await apApi<{ modelo: ApModelo }>(`/modelos/${atual.id}`, "PATCH", { nome, social });
      setModelos((l) => l.map((m) => (m.id === atual.id ? r.modelo : m)));
    } else {
      const r = await apApi<{ modelo: ApModelo }>("/modelos", "POST", { nome, social, copiarDe });
      setModelos((l) => [...l, r.modelo]);
    }
    setModeloModal(null);
  }

  async function duplicarModelo(m: ApModelo) {
    try {
      const r = await apApi<{ modelo: ApModelo }>("/modelos", "POST", { nome: `${m.nome} (cópia)`.slice(0, 60), social: m.social, copiarDe: m.id });
      setModelos((l) => [...l, r.modelo]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível duplicar o modelo");
    }
  }

  async function confirmarExclusaoModelo() {
    if (!excluirModelo) return;
    try {
      await apApi(`/modelos/${excluirModelo.id}`, "DELETE");
      setModelos((l) => l.filter((m) => m.id !== excluirModelo.id));
      setExcluirModelo(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir o modelo");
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
            subtitle="Propostas com diagnóstico ao vivo e alinhamentos comerciais com o time de cada cliente"
            actions={
              <>
                <Button variant="outline" size="medium" signature icon={<SlidersHorizontal />} onClick={() => setFicha("premissas")}>
                  Premissas
                </Button>
                <Button size="medium" signature icon={<Plus />} onClick={() => setEscolherTipo(true)}>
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
              const deck = deckDe(ap.edicoes);
              const al = deck === "alinhamento";
              const mova = deck === "mova";
              const inst = deck === "institucional" || mova;
              const r = diagnosticar(ap.diag, premissas);
              const st = statusDaNota(r.nota);
              const inv = calcularInvestimento(ap.dados);
              const ala = alinhamento(ap.diag);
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
                    {deck === "proposta" && (
                      <div className="absolute right-4 top-3.5">
                        <MiniAnel nota={r.nota} cor={COR[st]} />
                      </div>
                    )}
                    <div className="absolute bottom-5 left-5 right-16">
                      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#7c878e]">{al ? "Alinhamento comercial" : mova ? "Mova · Lavie" : inst ? "Institucional" : "Plano de vendas"}</p>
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
                        {al ? "Alinhamento comercial" : mova ? "Apresentação do Mova" : inst ? "Apresentação institucional" : ap.dados.tipo} · {quando(ap.updated_at)}
                        {deck === "proposta" && inv.mensal > 0 ? ` · ${brl(inv.mensal)}/mês` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 opacity-80 transition group-hover:opacity-100">
                      {!inst && (
                        <button
                          type="button"
                          className={iconBtn}
                          title={al ? "Baixar o guia de atendimento em PDF" : "Baixar PDF do diagnóstico e proposta"}
                          aria-label="Baixar PDF"
                          onClick={() => void pdf(ap)}
                        >
                          <FileDown size={14} />
                        </button>
                      )}
                      <button type="button" className={iconBtn} title="Copiar link para o cliente" aria-label="Copiar link" onClick={() => void copiarLink(ap.id)}>
                        <Link2 size={14} />
                      </button>
                      <button type="button" className={iconBtn} title="Duplicar" aria-label="Duplicar" disabled={ocupado === ap.id} onClick={() => void duplicar(ap)}>
                        <Copy size={14} />
                      </button>
                      <button type="button" className={`${iconBtn} hover:text-rose-400`} title="Excluir" aria-label={`Excluir ${ap.cliente}`} onClick={() => setExcluir(ap)}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                  {inst ? (
                    <div className="mt-2 flex flex-wrap gap-1.5 px-1">
                      <span className="rounded-full border border-[var(--glass-border)] px-2.5 py-0.5 text-[11px] text-[var(--muted-foreground)]">{mova ? "Lavie, lazer, plantas e condição de entrada" : "Quem somos, metodologia e resultados"}</span>
                    </div>
                  ) : al ? (
                    <div className="mt-2 flex flex-wrap gap-1.5 px-1">
                      <span className="rounded-full border border-[var(--glass-border)] px-2.5 py-0.5 text-[11px] text-[var(--muted-foreground)]">
                        {ap.diag.alCorretores ? `${ap.diag.alCorretores} corretores responderam` : "Respostas dos corretores não preenchidas"}
                      </span>
                      {ala.contato && (
                        <span className="rounded-full border border-[var(--glass-border)] px-2.5 py-0.5 text-[11px] text-[var(--muted-foreground)]">{ala.contato.msg}% começa por mensagem</span>
                      )}
                    </div>
                  ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5 px-1">
                    <span className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold" style={{ color: COR[st], borderColor: `${COR[st]}55`, background: `${COR[st]}14` }}>
                      {r.nota === null ? "Diagnóstico não feito" : `Nota ${r.nota} · ${STATUS_ROTULO[st]}`}
                    </span>
                    {r.perdaMes !== null && (
                      <span className="rounded-full border border-[var(--glass-border)] px-2.5 py-0.5 text-[11px] text-[var(--muted-foreground)]">{brl(r.perdaMes)}/mês na mesa</span>
                    )}
                  </div>
                  )}
                </motion.article>
              );
            })}

            <motion.button
              type="button"
              onClick={() => setEscolherTipo(true)}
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

        {!erro && modelos.length > 0 && (
          <section className="space-y-3 pt-6">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-title)]">Modelos</h2>
              <p className="text-xs text-[var(--muted-foreground)]">Cada apresentação nova nasce de um modelo. Clique para editar textos, fotos e imagens.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {modelos.map((m, i) => (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: i * 0.05, ease: [0.2, 0.8, 0.2, 1] }}
                  className="group relative overflow-hidden rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-soft)] p-4 backdrop-blur-xl transition duration-500 hover:-translate-y-0.5 hover:border-white/25"
                >
                  <Link href={`/apresentacoes/modelos/${m.id}`} className="absolute inset-0" aria-label={`Editar o modelo ${m.nome}`} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/g-cinza.svg" alt="" className="pointer-events-none absolute -right-3 -top-3 h-20 w-auto opacity-[.08] transition duration-500 group-hover:opacity-20" />
                  <p className="ap-disp relative pr-10 text-lg leading-tight text-[var(--text-title)]">{m.nome}</p>
                  <p className="relative mt-1 text-[11px] text-[var(--muted-foreground)]">
                    {m.deck === "alinhamento" ? "Alinhamento comercial" : m.deck === "institucional" ? "Institucional" : m.deck === "mova" ? "Mova · Lavie" : m.social ? "Proposta com social media" : "Proposta sem social media"} · editado em {quando(m.updated_at)}
                  </p>
                  <div className="relative mt-3 flex gap-1.5">
                    <button type="button" className={iconBtn} title="Renomear e configurar" aria-label="Renomear e configurar" onClick={() => setModeloModal({ modelo: m })}>
                      <Pencil size={13} />
                    </button>
                    <button type="button" className={iconBtn} title="Duplicar modelo" aria-label="Duplicar modelo" onClick={() => void duplicarModelo(m)}>
                      <Copy size={13} />
                    </button>
                    {modelos.filter((x) => x.deck === m.deck).length > 1 && (
                      <button type="button" className={`${iconBtn} hover:text-rose-400`} title="Excluir modelo" aria-label={`Excluir o modelo ${m.nome}`} onClick={() => setExcluirModelo(m)}>
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </motion.div>
              ))}
              <button
                type="button"
                onClick={() => setModeloModal({ modelo: null })}
                className="flex min-h-[112px] items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--glass-border)] text-sm text-[var(--muted-foreground)] transition hover:border-white/35 hover:text-[var(--text-title)]"
              >
                <Plus size={16} /> Novo modelo
              </button>
            </div>
          </section>
        )}
      </div>

      <FichaModal
        open={!!ficha}
        modo={ficha ?? "novo"}
        premissas={premissas}
        modelos={modelos.filter((m) => m.deck === "proposta")}
        onClose={() => setFicha(null)}
        onSalvar={criar}
      />
      <AlinhamentoModal
        open={novoAlinhamento}
        modo="novo"
        modelos={modelos.filter((m) => m.deck === "alinhamento")}
        onClose={() => setNovoAlinhamento(false)}
        onSalvar={criarAlinhamento}
      />
      <InstitucionalModal open={!!novoInstitucional} modo="novo" variante={novoInstitucional || "institucional"} onClose={() => setNovoInstitucional(false)} onSalvar={criarInstitucional} />
      {escolherTipo && (
        <TipoModal
          onClose={() => setEscolherTipo(false)}
          onEscolher={(tipo) => {
            setEscolherTipo(false);
            if (tipo === "alinhamento") setNovoAlinhamento(true);
            else if (tipo === "institucional" || tipo === "mova") setNovoInstitucional(tipo);
            else setFicha("novo");
          }}
        />
      )}
      {modeloModal && <ModeloModal modelo={modeloModal.modelo} modelos={modelos} onClose={() => setModeloModal(null)} onSalvar={salvarModelo} />}
      <ConfirmActionModal
        open={!!excluirModelo}
        title="Excluir modelo?"
        description={`O modelo "${excluirModelo?.nome ?? ""}" será apagado. As apresentações já criadas a partir dele não mudam.`}
        onCancel={() => setExcluirModelo(null)}
        onConfirm={confirmarExclusaoModelo}
      />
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

/** Primeiro passo de "Nova apresentação": proposta de venda, alinhamento comercial ou institucional. */
function TipoModal({ onClose, onEscolher }: { onClose: () => void; onEscolher: (tipo: "proposta" | "alinhamento" | "institucional" | "mova") => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const opcoes = [
    {
      tipo: "proposta" as const,
      icone: <Presentation size={20} />,
      titulo: "Proposta de venda",
      texto: "Diagnóstico ao vivo, vendas na mesa, plano de 90 dias e investimento para fechar com um cliente novo.",
    },
    {
      tipo: "alinhamento" as const,
      icone: <MessagesSquare size={20} />,
      titulo: "Alinhamento comercial",
      texto: "Para o time comercial de um cliente: usa as respostas da Análise Comercial (tempo de resposta, mensagem × ligação, qualidade dos leads).",
    },
    {
      tipo: "institucional" as const,
      icone: <Building2 size={20} />,
      titulo: "Institucional",
      texto: "Apresenta a Genesy: quem somos, números, clientes, metodologia e resultados. Sem proposta. Só pede o nome.",
    },
    {
      tipo: "mova" as const,
      icone: <Waves size={20} />,
      titulo: "Mova · Lavie",
      texto: "Apresentação comercial do Mova para o comprador: Lavie, João Pessoa, lazer, plantas e a condição de entrada. Só pede o nome do cliente.",
    },
  ];
  return (
    <div data-ap-modal className="lc-modal-backdrop fixed inset-0 z-[300] flex items-end justify-center sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="lc-modal-panel w-full max-w-3xl rounded-t-2xl text-[var(--text-title)] sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <h2 className="text-base font-semibold">Que apresentação você vai fazer?</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)]">
            <X size={16} />
          </button>
        </div>
        <div className="grid gap-3 p-5 sm:grid-cols-2">
          {opcoes.map((o) => (
            <button
              key={o.tipo}
              type="button"
              autoFocus={o.tipo === "proposta"}
              onClick={() => onEscolher(o.tipo)}
              className="group flex flex-col items-start gap-3 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg-soft)] p-5 text-left transition duration-300 hover:-translate-y-0.5 hover:border-white/35"
            >
              <span className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--glass-border)] bg-white/5 text-[var(--text-title)]">{o.icone}</span>
              <span className="ap-disp text-lg leading-tight">{o.titulo}</span>
              <span className="text-xs leading-5 text-[var(--muted-foreground)]">{o.texto}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ModeloModal({
  modelo,
  modelos,
  onClose,
  onSalvar,
}: {
  modelo: ApModelo | null;
  modelos: ApModelo[];
  onClose: () => void;
  onSalvar: (nome: string, social: boolean, copiarDe: string | null) => Promise<void>;
}) {
  const [nome, setNome] = useState(modelo?.nome ?? "");
  const [social, setSocial] = useState(modelo?.social ?? false);
  const [copiarDe, setCopiarDe] = useState<string | null>(modelos[0]?.id ?? null);
  const alinhamentoModelo = (modelo ?? modelos.find((m) => m.id === copiarDe))?.deck !== "proposta";
  const [salvando, setSalvando] = useState(false);
  const input = "lc-form-control h-10 w-full rounded-xl px-3 text-sm";

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return toast.error("Dê um nome ao modelo.");
    setSalvando(true);
    try {
      await onSalvar(nome.trim(), social, copiarDe);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar o modelo");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="lc-modal-backdrop fixed inset-0 z-[300] flex items-end justify-center sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={salvar} className="lc-modal-panel w-full max-w-md rounded-t-2xl text-[var(--text-title)] sm:rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-4">
          <h2 className="text-base font-semibold">{modelo ? "Configurar modelo" : "Novo modelo"}</h2>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)]">
            <X size={16} />
          </button>
        </div>
        <div className="space-y-4 px-5 py-5">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold">Nome</span>
            <input className={input} value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Lançamentos com social media" autoFocus />
          </label>
          {!modelo && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold">Começar a partir de</span>
              <select className={input} value={copiarDe ?? ""} onChange={(e) => setCopiarDe(e.target.value || null)}>
                {modelos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}
                    {m.deck === "alinhamento" ? " (alinhamento comercial)" : m.deck === "institucional" ? " (institucional)" : m.deck === "mova" ? " (Mova)" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!alinhamentoModelo && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] px-3 py-2.5">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#22d07d]" checked={social} onChange={(e) => setSocial(e.target.checked)} />
            <span>
              <span className="block text-xs font-semibold">Inclui social media</span>
              <span className="block text-[11px] leading-4 text-[var(--muted-foreground)]">Apresentações deste modelo já começam com o slide de social media e o serviço na proposta.</span>
            </span>
          </label>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t border-[var(--border)] px-5 py-3.5">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={salvando}>
            Salvar
          </Button>
        </div>
      </form>
    </div>
  );
}
