"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Download, Mail, MessageCircle, Search, Send, Users } from "lucide-react";
import { toast } from "sonner";
import { formatarTempo, rotuloSessao } from "@/lib/aovivo/agenda";
import { mascaraTelefone } from "@/lib/aovivo/mascara";
import type { AoVivoInscrito } from "@/lib/aovivo/types";
import { aoVivoApi, dinheiro, type SessaoNumeros } from "./api";
import { Segmentos } from "./ui";

type Filtro = "todos" | "entraram" | "nao_entraram" | "oferta" | "compraram";

interface Resposta {
  inscritos: AoVivoInscrito[];
  limite: boolean;
  crm_configurado: boolean;
  origem_configurada: boolean;
}

const POR_PAGINA = 100;
const campo = "lc-form-control h-10 w-full rounded-xl px-3 text-sm";

function dataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function digitos(v: string) {
  return v.replace(/\D/g, "");
}

function semAcento(v: string) {
  return v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function Selo({ children, tom = "neutro" }: { children: React.ReactNode; tom?: "neutro" | "verde" | "azul" | "ambar" }) {
  const cores = {
    neutro: { color: "var(--muted-foreground)", background: "var(--hover)" },
    verde: { color: "#34d399", background: "rgba(52,211,153,.1)" },
    azul: { color: "#60a5fa", background: "rgba(96,165,250,.1)" },
    ambar: { color: "#fbbf24", background: "rgba(251,191,36,.1)" },
  }[tom];
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium" style={cores}>
      {children}
    </span>
  );
}

function Participacao({ p }: { p: AoVivoInscrito }) {
  return (
    <div className="flex flex-wrap gap-1">
      {p.entrou_em ? <Selo tom="azul">Assistiu{p.assistiu_ate_seg > 0 ? ` até ${formatarTempo(p.assistiu_ate_seg)}` : ""}</Selo> : <Selo>Não entrou</Selo>}
      {p.clicou_oferta_em && <Selo tom="ambar">Clicou na oferta</Selo>}
      {p.comprou_em && <Selo tom="verde">Comprou{p.valor_compra ? ` · ${dinheiro(p.valor_compra)}` : ""}</Selo>}
    </div>
  );
}

function BotaoCrm({ leadId }: { leadId: string | null }) {
  if (!leadId) {
    return (
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] opacity-40" title="Esta pessoa não está no CRM">
        —
      </span>
    );
  }
  return (
    <Link
      href={`/crm?lead=${encodeURIComponent(leadId)}`}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--text-title)] transition hover:bg-[var(--hover)]"
      title="Abrir no CRM"
      aria-label="Abrir lead no CRM"
    >
      <ArrowUpRight size={15} />
    </Link>
  );
}

function baixarCsv(lista: AoVivoInscrito[], tituloEvento: string) {
  const origem = window.location.origin;
  const celula = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const linhas = [
    ["Nome", "WhatsApp", "E-mail", "Transmissão", "Inscrito em", "Entrou", "Assistiu até", "Clicou na oferta", "Comprou", "Valor", "Lead no CRM"],
    ...lista.map((p) => [
      p.nome,
      mascaraTelefone(p.whatsapp),
      p.email ?? "",
      p.sessao_inicio ? new Date(p.sessao_inicio).toLocaleString("pt-BR") : "",
      new Date(p.inscrito_em).toLocaleString("pt-BR"),
      p.entrou_em ? "Sim" : "Não",
      p.entrou_em ? formatarTempo(p.assistiu_ate_seg) : "",
      p.clicou_oferta_em ? "Sim" : "Não",
      p.comprou_em ? "Sim" : "Não",
      p.valor_compra ? String(p.valor_compra).replace(".", ",") : "",
      p.crm_lead_id ? `${origem}/crm?lead=${p.crm_lead_id}` : "",
    ]),
  ];
  const csv = "﻿" + linhas.map((l) => l.map(celula).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `inscritos-${tituloEvento.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "evento"}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function InscritosTab({ eventoId, tituloEvento, sessoes }: { eventoId: string; tituloEvento: string; sessoes: SessaoNumeros[] }) {
  const [dados, setDados] = useState<Resposta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [busca, setBusca] = useState("");
  const [sessaoId, setSessaoId] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      setDados(await aoVivoApi<Resposta>(`/${eventoId}/inscritos`));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [eventoId]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const sessoesOrdenadas = useMemo(() => [...sessoes].sort((a, b) => b.inicio.localeCompare(a.inicio)), [sessoes]);

  const lista = useMemo(() => {
    const todos = dados?.inscritos ?? [];
    const termo = semAcento(busca.trim());
    const termoDigitos = digitos(busca);
    return todos.filter((p) => {
      if (sessaoId && p.sessao_id !== sessaoId) return false;
      if (filtro === "entraram" && !p.entrou_em) return false;
      if (filtro === "nao_entraram" && p.entrou_em) return false;
      if (filtro === "oferta" && !p.clicou_oferta_em) return false;
      if (filtro === "compraram" && !p.comprou_em) return false;
      if (!termo) return true;
      return semAcento(p.nome).includes(termo) || semAcento(p.email ?? "").includes(termo) || (termoDigitos.length >= 3 && digitos(p.whatsapp).includes(termoDigitos));
    });
  }, [dados, busca, sessaoId, filtro]);

  useEffect(() => setMostrar(POR_PAGINA), [busca, sessaoId, filtro]);

  const todos = dados?.inscritos ?? [];
  const foraDoCrm = todos.filter((p) => !p.crm_lead_id).length;

  async function enviarAoCrm() {
    setEnviando(true);
    try {
      const r = await aoVivoApi<{ enviados: number; restantes: number }>(`/${eventoId}/inscritos`, "POST", { acao: "enviar_crm" });
      toast.success(r.enviados === 1 ? "1 inscrito enviado ao CRM" : `${r.enviados} inscritos enviados ao CRM`);
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar");
    } finally {
      setEnviando(false);
    }
  }

  if (erro) return <div className="lc-card rounded-2xl p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</div>;
  if (!dados) return <div className="lc-card h-72 animate-pulse rounded-2xl" />;

  const visiveis = lista.slice(0, mostrar);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { rotulo: "Inscritos", valor: todos.length },
          { rotulo: "Entraram na sala", valor: todos.filter((p) => p.entrou_em).length },
          { rotulo: "Clicaram na oferta", valor: todos.filter((p) => p.clicou_oferta_em).length },
          { rotulo: "No CRM", valor: todos.length - foraDoCrm },
        ].map((k, i) => (
          <motion.div key={k.rotulo} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="lc-card rounded-2xl p-4">
            <p className="text-xs text-[var(--muted-foreground)]">{k.rotulo}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums tracking-tight text-[var(--text-title)]">{k.valor}</p>
          </motion.div>
        ))}
      </div>

      {foraDoCrm > 0 && (
        <div className="lc-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-3.5">
          <p className="text-xs text-[var(--muted-foreground)]">
            {foraDoCrm === 1 ? "1 inscrito ainda não está no CRM" : `${foraDoCrm} inscritos ainda não estão no CRM`}
            {dados.crm_configurado ? "." : ". Escolha a etapa do CRM em Integrações e publique para poder enviar."}
          </p>
          {dados.crm_configurado && (
            <button type="button" disabled={enviando} onClick={() => void enviarAoCrm()} className="lc-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs disabled:opacity-50">
              <Send size={13} /> {enviando ? "Enviando…" : "Enviar ao CRM"}
            </button>
          )}
        </div>
      )}

      <section className="lc-card rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="relative min-w-0 flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
            <input className={`${campo} pl-9`} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, e-mail ou WhatsApp" aria-label="Buscar inscrito" />
          </label>
          <select aria-label="Transmissão" className={`${campo} lg:w-56`} value={sessaoId} onChange={(e) => setSessaoId(e.target.value)}>
            <option value="">Todas as transmissões</option>
            {sessoesOrdenadas.map((s) => (
              <option key={s.id} value={s.id}>
                {rotuloSessao(s.inicio)}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => baixarCsv(lista, tituloEvento)} disabled={!lista.length} className="lc-btn inline-flex shrink-0 items-center justify-center gap-1.5 px-3.5 py-2 text-xs disabled:opacity-40">
            <Download size={13} /> Baixar planilha
          </button>
        </div>
        <div className="mt-3 overflow-x-auto">
          <Segmentos<Filtro>
            valor={filtro}
            opcoes={[
              { valor: "todos", rotulo: "Todos" },
              { valor: "entraram", rotulo: "Entraram" },
              { valor: "nao_entraram", rotulo: "Não entraram" },
              { valor: "oferta", rotulo: "Clicaram na oferta" },
              { valor: "compraram", rotulo: "Compraram" },
            ]}
            onChange={setFiltro}
          />
        </div>

        {!todos.length ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <Users size={22} className="text-[var(--muted-foreground)]" />
            <p className="text-sm text-[var(--text-title)]">Ninguém se inscreveu ainda</p>
            <p className="text-xs text-[var(--muted-foreground)]">As inscrições aparecem aqui assim que alguém preencher a página.</p>
          </div>
        ) : !lista.length ? (
          <p className="py-14 text-center text-xs text-[var(--muted-foreground)]">Nenhum inscrito com esses filtros.</p>
        ) : (
          <>
            {/* Computador: tabela */}
            <div className="mt-4 hidden overflow-x-auto lg:block">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[11px] uppercase tracking-wide text-[var(--muted-foreground)]">
                    <th className="py-2.5 pr-4 font-medium">Pessoa</th>
                    <th className="py-2.5 pr-4 font-medium">WhatsApp</th>
                    <th className="py-2.5 pr-4 font-medium">Transmissão</th>
                    <th className="py-2.5 pr-4 font-medium">Inscrição</th>
                    <th className="py-2.5 pr-4 font-medium">Participação</th>
                    <th className="py-2.5 text-right font-medium">CRM</th>
                  </tr>
                </thead>
                <tbody>
                  {visiveis.map((p) => (
                    <tr key={p.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--hover)]/40">
                      <td className="max-w-[260px] py-3 pr-4">
                        <p className="truncate font-medium text-[var(--text-title)]">{p.nome || "Sem nome"}</p>
                        {p.email ? (
                          <a href={`mailto:${p.email}`} className="block truncate text-xs text-[var(--muted-foreground)] hover:text-[var(--text-title)]">
                            {p.email}
                          </a>
                        ) : (
                          <span className="text-xs text-[var(--muted-foreground)] opacity-60">sem e-mail</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4">
                        {p.whatsapp ? (
                          <a href={`https://wa.me/${digitos(p.whatsapp)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 tabular-nums text-[var(--text-title)] hover:underline" title="Abrir conversa no WhatsApp">
                            <MessageCircle size={13} className="text-[#25d366]" />
                            {mascaraTelefone(p.whatsapp)}
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-xs text-[var(--muted-foreground)]">{p.sessao_inicio ? rotuloSessao(p.sessao_inicio) : "—"}</td>
                      <td className="whitespace-nowrap py-3 pr-4 text-xs tabular-nums text-[var(--muted-foreground)]">{dataHora(p.inscrito_em)}</td>
                      <td className="py-3 pr-4">
                        <Participacao p={p} />
                      </td>
                      <td className="py-3 text-right">
                        <BotaoCrm leadId={p.crm_lead_id} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Celular: cartões */}
            <div className="mt-4 space-y-2.5 lg:hidden">
              {visiveis.map((p) => (
                <div key={p.id} className="rounded-xl border border-[var(--border)] p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--text-title)]">{p.nome || "Sem nome"}</p>
                      <p className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
                        {p.sessao_inicio ? rotuloSessao(p.sessao_inicio) : "—"} · inscrito {dataHora(p.inscrito_em)}
                      </p>
                    </div>
                    <BotaoCrm leadId={p.crm_lead_id} />
                  </div>
                  <div className="mt-2.5 flex flex-col gap-1 text-xs">
                    {p.whatsapp && (
                      <a href={`https://wa.me/${digitos(p.whatsapp)}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 tabular-nums text-[var(--text-title)]">
                        <MessageCircle size={13} className="text-[#25d366]" /> {mascaraTelefone(p.whatsapp)}
                      </a>
                    )}
                    {p.email && (
                      <a href={`mailto:${p.email}`} className="inline-flex min-w-0 items-center gap-1.5 text-[var(--muted-foreground)]">
                        <Mail size={13} className="shrink-0" /> <span className="truncate">{p.email}</span>
                      </a>
                    )}
                  </div>
                  <div className="mt-2.5">
                    <Participacao p={p} />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--muted-foreground)]">
              <span>
                {visiveis.length === lista.length ? `${lista.length} ${lista.length === 1 ? "inscrito" : "inscritos"}` : `Mostrando ${visiveis.length} de ${lista.length}`}
                {dados.limite && " · mostrando os 5.000 mais recentes"}
              </span>
              {visiveis.length < lista.length && (
                <button type="button" onClick={() => setMostrar((m) => m + POR_PAGINA)} className="lc-btn px-3 py-1.5 text-xs">
                  Mostrar mais
                </button>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
