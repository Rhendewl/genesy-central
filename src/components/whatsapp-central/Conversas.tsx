"use client";

import { SearchPicker } from "@/components/ui/SearchPicker";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, BadgeCheck, BellRing, Bot, ChevronDown, Paperclip, Zap, ExternalLink, FileText, Hand, IdCard, MessagesSquare, Search, Send, Undo2, type LucideIcon, Wallet } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { inputClass } from "@/components/membros/admin/shared";
import { crmNotificationUrl } from "@/lib/crm/notification-url";
import { janelaAberta, janelaRestanteMs } from "@/lib/whatsapp-central/rules";
import { fichaEmLinhas } from "@/lib/whatsapp-central/ia";
import { IA_ESTADO_ROTULO, PERFIL_ROTULO, type WaContato, type WaMensagem, type WaMidia, type WaModelo } from "@/lib/whatsapp-central/types";
import { dataHora, duracao, telefone, waApi, type ConversaPayload } from "./api";
import { Cartao, Compositor, Etiqueta, VERDE } from "./pecas";

const JanelaDoLead = dynamic(() => import("./JanelaDoLead").then((m) => m.JanelaDoLead), { ssr: false });

const ETIQUETA_MENOR = "!px-2 !py-0.5 !text-[10px]";
// No celular os botões do cabeçalho ficam com altura de toque confortável.
const BOTAO_MENOR = "!h-9 !px-3 !text-xs sm:!h-7 sm:!px-2.5 sm:!text-[11px]";

const SEM_MIDIA: WaMidia = { midia_tipo: null, midia_url: null, midia_nome: null };
type FiltroId = "todas" | "aguardando" | "qualificados" | "automatico";
type Contagens = Record<FiltroId, number>;
/** `aviso`: a aba ganha um selo com a contagem quando há conversa ali pedindo atenção. */
const FILTROS: { id: FiltroId; rotulo: string; titulo: string; icone: LucideIcon; aviso?: string }[] = [
  { id: "todas", rotulo: "Todas", titulo: "Todas as conversas", icone: MessagesSquare },
  { id: "aguardando", rotulo: "Aguardando", titulo: "Aguardando você", icone: BellRing, aviso: "#fbbf24" },
  { id: "qualificados", rotulo: "Qualificados", titulo: "Qualificados pela IA", icone: BadgeCheck, aviso: "#34d399" },
  { id: "automatico", rotulo: "Automático", titulo: "No automático", icone: Bot },
];
const VAZIO: Record<FiltroId, string> = {
  todas: "Nenhuma conversa ainda. Elas aparecem aqui quando um lead recebe ou manda mensagem.",
  aguardando: "Ninguém aguardando resposta.",
  qualificados: "Nenhum lead qualificado esperando por você.",
  automatico: "Nenhuma conversa no automático.",
};
const iniciais = (nome: string | null) => {
  const partes = String(nome ?? "").trim().split(/\s+/).filter(Boolean);
  return partes.length ? (partes[0][0] + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase() : "#";
};
const semAcento = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Hora se for de hoje, "Ontem", ou a data: como numa lista de conversas. */
function quando(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const dia = (x: Date) => x.toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" });
  const agora = new Date();
  if (dia(d) === dia(agora)) return d.toLocaleTimeString("pt-BR", { timeZone: "America/Fortaleza", hour: "2-digit", minute: "2-digit" });
  if (dia(d) === dia(new Date(agora.getTime() - 86_400_000))) return "Ontem";
  return d.toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit" });
}
const STATUS_MSG: Record<string, string> = {
  fila: "na fila",
  processando: "enviando",
  aguardando_aprovacao: "esperando aprovação da Meta",
  simulada: "simulada",
  enviada: "enviada",
  entregue: "entregue",
  lida: "lida",
  falhou: "falhou",
  pulada: "não enviada",
  cancelada: "cancelada",
};
const ORIGEM_MSG: Record<string, string> = { disparo: "Disparo", automacao: "Automação", manual: "Você", ia: "IA", lembrete: "Lembrete" };
// Produto com pagamento antes de marcar: o que mostrar na conversa em cada passo.
const PAGAMENTO_FAIXA: Record<string, { titulo: string; texto: string; cor: string }> = {
  aguardando_comprovante: { titulo: "Aguardando o pagamento", texto: "O lead recebeu os dados de pagamento. Se o valor já entrou, você pode confirmar sem esperar ele avisar.", cor: "#fbbf24" },
  nao_localizado: { titulo: "Pagamento não localizado", texto: "Foi pedido um novo comprovante ao lead.", cor: "#f87171" },
  em_validacao: { titulo: "O lead avisou que pagou", texto: "Confira se o valor entrou. Confirmando, ele recebe a confirmação e o agendamento segue.", cor: "#38bdf8" },
  confirmado: { titulo: "Pagamento confirmado", texto: "", cor: "#22c55e" },
};
const IA_TOM = { ativa: "neutro", nutricao: "ambar", transferida: "verde" } as const;

function Janela({ contato, className }: { contato: Pick<WaContato, "last_inbound_at" | "opt_out_at">; className?: string }) {
  if (contato.opt_out_at) return <Etiqueta tom="vermelho" className={className}>Pediu para parar</Etiqueta>;
  const agora = new Date();
  if (!janelaAberta(contato.last_inbound_at, agora)) return <Etiqueta className={className}>Janela fechada</Etiqueta>;
  return <Etiqueta tom="ambar" className={className}>Janela fecha em {duracao(janelaRestanteMs(contato.last_inbound_at, agora))}</Etiqueta>;
}

export function Conversas() {
  const [filtro, setFiltro] = useState<FiltroId>("todas");
  const [contagens, setContagens] = useState<Contagens | null>(null);
  // Quem pediu menos movimento no sistema vê a seleção trocar de lugar sem deslizar.
  const semMovimento = useReducedMotion();
  const deslize = semMovimento ? { duration: 0 } : { type: "spring" as const, stiffness: 420, damping: 36, mass: 0.9 };
  const [busca, setBusca] = useState("");
  const [contatos, setContatos] = useState<WaContato[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [abertoId, setAbertoId] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const j = await waApi<{ contatos: WaContato[]; contagens?: Contagens }>(`/conversas?filtro=${filtro}&busca=${encodeURIComponent(busca)}`);
      setContatos(j.contatos);
      if (j.contagens) setContagens(j.contagens);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [filtro, busca]);

  useEffect(() => {
    const inicial = new URLSearchParams(window.location.search).get("contato");
    if (inicial) {
      setAbertoId(inicial);
      setFiltro("todas");
    }
  }, []);

  useEffect(() => {
    const espera = setTimeout(() => void carregar(), busca ? 350 : 0);
    const t = setInterval(() => void carregar(), 15000);
    return () => {
      clearTimeout(espera);
      clearInterval(t);
    };
  }, [carregar, busca]);

  function abrir(id: string | null) {
    setAbertoId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("contato", id);
    else url.searchParams.delete("contato");
    window.history.replaceState(null, "", url);
  }

  // No desktop as três colunas têm a mesma altura fixa, com ou sem conteúdo; o que não couber rola dentro do cartão.
  return (
    <div className={`grid grid-cols-[minmax(0,1fr)] items-start gap-3 lg:grid-cols-[320px_minmax(0,1fr)] xl:items-stretch xl:h-[clamp(580px,calc(100vh-300px),860px)]`}>
      <div className={`min-h-0 min-w-0 xl:h-full ${abertoId ? "hidden lg:block" : ""}`}>
      <Cartao brilho={0} cheio className="flex flex-col p-3">
        <div role="tablist" aria-label="Filtrar conversas" className="lc-capsula mb-2.5 grid shrink-0 grid-cols-4 gap-1 rounded-[18px] p-1">
          {FILTROS.map((f) => {
            const ativo = filtro === f.id;
            const total = contagens?.[f.id] ?? 0;
            const avisar = Boolean(f.aviso) && total > 0;
            const Icone = f.icone;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={ativo}
                title={avisar ? `${f.titulo}: ${total}` : f.titulo}
                onClick={() => setFiltro(f.id)}
                className="relative flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-[14px] px-1 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-emerald-400/60"
                style={{ color: ativo ? "var(--text-title)" : "var(--muted-foreground)" }}
              >
                {/* A seleção é uma peça só, que desliza de uma aba para a outra. */}
                {ativo && <motion.span layoutId="wa-filtro-ativo" aria-hidden="true" className="wa-selecao absolute inset-0 rounded-[14px]" transition={deslize} />}
                <Icone size={15} aria-hidden="true" className="relative transition-colors duration-200" style={ativo ? { color: VERDE } : undefined} />
                <span className="relative text-[10px] font-semibold leading-none">{f.rotulo}</span>
                {avisar && (
                  <span className="absolute right-1.5 top-1.5 grid h-[15px] min-w-[15px] place-items-center rounded-full px-1 text-[9px] font-bold leading-none" style={{ background: f.aviso, color: "#0b0f0d", boxShadow: `0 0 0 2px var(--background), 0 0 10px ${f.aviso}` }} aria-label={`${total} ${total === 1 ? "conversa" : "conversas"}`}>
                    {total > 99 ? "99+" : total}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="relative mb-2 shrink-0">
          <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome ou número" aria-label="Buscar conversa" className={`${inputClass} h-9 w-full pl-8 text-xs`} />
        </div>
        <div className="max-h-[62vh] min-h-0 overflow-y-auto xl:max-h-none xl:flex-1">
          {!contatos && !erro && <div className="h-24 animate-pulse rounded-xl bg-[var(--hover)]" />}
          {erro && <p className="px-2 py-6 text-center text-xs text-[var(--muted-foreground)]">{erro}</p>}
          {contatos?.length === 0 && <p className="px-3 py-8 text-center text-xs leading-5 text-[var(--muted-foreground)]">{busca ? "Nenhuma conversa com essa busca." : VAZIO[filtro]}</p>}
          {contatos?.map((c) => {
            const nova = c.nao_lidas > 0;
            const estado = c.opt_out_at ? "Pediu para parar" : c.assumido_por ? "Com uma pessoa" : c.ia_estado === "transferida" ? "Qualificado: aguarda você" : c.ia_estado ? `IA: ${IA_ESTADO_ROTULO[c.ia_estado].toLowerCase()}` : null;
            const corEstado = c.opt_out_at ? "#f87171" : c.assumido_por ? "#60a5fa" : c.ia_estado === "transferida" ? "#34d399" : "var(--muted-foreground)";
            return (
              <button key={c.id} type="button" onClick={() => abrir(c.id)} className={`relative flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors ${abertoId === c.id ? "" : "hover:bg-[var(--hover)]"}`}>
                {abertoId === c.id && <motion.span layoutId="wa-conversa-ativa" aria-hidden="true" className="wa-selecao absolute inset-0 rounded-xl" transition={deslize} />}
                <span aria-hidden="true" className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full text-[12px] font-bold" style={{ background: `linear-gradient(145deg, color-mix(in srgb, ${VERDE} 30%, transparent), color-mix(in srgb, var(--text-title) 8%, transparent))`, color: "var(--text-title)", boxShadow: "inset 0 0 0 1px var(--border)" }}>
                  {iniciais(c.nome)}
                </span>
                <span className="relative min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className={`truncate text-[13px] text-[var(--text-title)] ${nova ? "font-bold" : "font-semibold"}`}>{c.nome || telefone(c.phone)}</span>
                    <span className="shrink-0 text-[10.5px] tabular-nums" style={{ color: nova ? VERDE : "var(--muted-foreground)" }}>{quando(c.ultima_em)}</span>
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className={`truncate text-xs ${nova ? "text-[var(--text-title)]" : "text-[var(--muted-foreground)]"}`}>{c.ultima_previa || "Sem mensagens"}</span>
                    {nova && <span className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-full px-1 text-[10px] font-bold" style={{ background: VERDE, color: "#04140c" }} aria-label={`${c.nao_lidas} ${c.nao_lidas === 1 ? "mensagem nova" : "mensagens novas"}`}>{c.nao_lidas > 99 ? "99+" : c.nao_lidas}</span>}
                  </span>
                  {estado && <span className="mt-1 block truncate text-[10.5px] font-medium" style={{ color: corEstado }}>{estado}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </Cartao>
      </div>
      {abertoId ? (
        <Conversa key={abertoId} id={abertoId} onVoltar={() => abrir(null)} onMudou={() => void carregar()} />
      ) : (
        <div className="hidden min-h-0 lg:block xl:h-full">
          <Cartao brilho={0} cheio className="flex flex-col items-center justify-center gap-2 p-10 text-center">
            <MessagesSquare size={26} aria-hidden="true" className="text-[var(--muted-foreground)]" />
            <p className="text-sm font-semibold text-[var(--text-title)]">Escolha uma conversa</p>
            <p className="max-w-sm text-xs leading-5 text-[var(--muted-foreground)]">As respostas dos leads chegam aqui. Quando alguém responde, a automação para e você pode assumir o atendimento.</p>
          </Cartao>
        </div>
      )}
    </div>
  );
}

function Bolha({ m }: { m: WaMensagem }) {
  const saida = m.direcao === "saida";
  const apagada = ["pulada", "cancelada", "falhou"].includes(m.status);
  return (
    <div className={`flex flex-col ${saida ? "items-end" : "items-start"}`}>
      <div className={`max-w-[78%] px-3 py-2 text-[13px] leading-[1.45] ${saida ? "wa-bolha-saida" : "wa-bolha-entrada"}`} style={{ borderRadius: saida ? "14px 4px 14px 14px" : "4px 14px 14px 14px", opacity: apagada ? 0.55 : 1 }}>
        {m.midia_url &&
          (m.midia_tipo === "imagem" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.midia_url} alt="" className="mb-2 max-h-52 rounded-lg object-cover" />
          ) : (
            <a href={m.midia_url} target="_blank" rel="noreferrer" className="wa-bolha-anexo mb-2 flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs">
              <FileText size={14} />
              <span className="truncate">{m.midia_nome ?? "Arquivo"}</span>
            </a>
          ))}
        {m.corpo && <p className="whitespace-pre-wrap break-words">{m.corpo}</p>}
      </div>
      <span className="wa-chat-meta mt-1 text-[10px]">
        {saida ? `${ORIGEM_MSG[m.origem] ?? ""} · ${STATUS_MSG[m.status] ?? m.status}` : "Lead"} · {dataHora(m.enviada_em ?? m.agendada_para)}
        {apagada && m.motivo ? ` · ${m.motivo}` : ""}
      </span>
    </div>
  );
}

function Conversa({ id, onVoltar, onMudou }: { id: string; onVoltar: () => void; onMudou: () => void }) {
  const [dados, setDados] = useState<ConversaPayload | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [corpo, setCorpo] = useState("");
  const [midia, setMidia] = useState<WaMidia>(SEM_MIDIA);
  const [modeloId, setModeloId] = useState("");
  const [resposta, setResposta] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [indice, setIndice] = useState(0);
  const [janelaDoLead, setJanelaDoLead] = useState(false);
  // Pergunta "o pagamento entrou?": abre sozinha quando o lead avisou que pagou. "Depois" fecha até a próxima visita.
  const [perguntaAdiada, setPerguntaAdiada] = useState(false);
  const fim = useRef<HTMLDivElement>(null);
  const total = useRef(0);

  const carregar = useCallback(async () => {
    try {
      setDados(await waApi<ConversaPayload>(`/conversas/${id}`));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [id]);

  useEffect(() => {
    void carregar();
    const t = setInterval(() => void carregar(), 10000);
    return () => clearInterval(t);
  }, [carregar]);

  useEffect(() => {
    const n = dados?.mensagens.length ?? 0;
    if (n !== total.current) fim.current?.scrollIntoView({ block: "nearest" });
    total.current = n;
  }, [dados]);

  // Outra conversa, ou um novo aviso de pagamento na mesma: a pergunta volta a abrir.
  const pagamentoAtual = dados?.contato.ia_pagamento ?? null;
  useEffect(() => {
    if (pagamentoAtual !== "em_validacao") setPerguntaAdiada(false);
  }, [id, pagamentoAtual]);

  async function executar(acao: () => Promise<void>) {
    setOcupado(true);
    try {
      await acao();
      await carregar();
      onMudou();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    } finally {
      setOcupado(false);
    }
  }

  if (!dados) return erro ? <div className="min-h-0 xl:h-full"><Cartao cheio className="flex flex-col items-center justify-center p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</Cartao></div> : <div className="lc-card h-72 animate-pulse rounded-2xl xl:h-full" />;

  const { contato, lead } = dados;
  const aberta = janelaAberta(contato.last_inbound_at, new Date());
  const rapidas = dados.modelos.filter((m) => m.resposta_rapida);
  const aprovados = dados.modelos.filter((m) => !m.resposta_rapida);
  const enviar = () => executar(async () => {
    await waApi(`/conversas/${id}`, "POST", aberta ? { corpo, ...midia } : { modelo_id: modeloId });
    setCorpo("");
    setMidia(SEM_MIDIA);
    setModeloId("");
    toast.success("Mensagem enviada");
  });
  const acao = (a: string, ok: string) => executar(async () => {
    const r = await waApi<{ aviso?: string | null }>(`/conversas/${id}`, "PATCH", { acao: a });
    // Aviso: a ação valeu, mas o passo seguinte ficou com uma pessoa (ex.: a IA não está nesta conversa).
    if (r?.aviso) toast.message(r.aviso, { duration: 9000 });
    else toast.success(ok);
  });

  // Respostas rápidas: pelo cartão ao lado ou digitando "/" e o começo do título.
  function usarRapida(r: WaModelo) {
    setCorpo(r.corpo);
    setMidia({ midia_tipo: r.midia_tipo, midia_url: r.midia_url, midia_nome: r.midia_nome });
    setIndice(0);
    requestAnimationFrame(() => (document.querySelector('textarea[aria-label="Mensagem"]') as HTMLTextAreaElement | null)?.focus());
  }
  const barra = /^\/[^\n]*$/.test(corpo) ? semAcento(corpo.slice(1).trim()) : null;
  const sugestoes = barra === null || !aberta ? [] : rapidas.filter((r) => !barra || semAcento(r.nome).includes(barra) || semAcento(r.grupo ?? "").includes(barra)).sort((a, b) => Number(semAcento(b.nome).startsWith(barra)) - Number(semAcento(a.nome).startsWith(barra))).slice(0, 8);
  const marcada = Math.min(indice, Math.max(0, sugestoes.length - 1));
  function teclaNoMenu(e: React.KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (barra === null) return false;
    if (e.key === "Escape") { e.preventDefault(); setCorpo(""); return true; }
    if (!sugestoes.length) return e.key === "Enter" && !e.shiftKey ? (e.preventDefault(), true) : false; // não envia "/texto" por engano
    if (e.key === "ArrowDown") { e.preventDefault(); setIndice((marcada + 1) % sugestoes.length); return true; }
    if (e.key === "ArrowUp") { e.preventDefault(); setIndice((marcada - 1 + sugestoes.length) % sugestoes.length); return true; }
    if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") { e.preventDefault(); usarRapida(sugestoes[marcada]); return true; }
    return false;
  }

  return (
    <div className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-3 xl:h-full xl:grid-cols-[minmax(0,1fr)_280px] xl:items-stretch">
      <div className="min-h-0 min-w-0 xl:h-full">
      <Cartao brilho={0} cheio className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" onClick={onVoltar} aria-label="Voltar à lista" className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)] lg:hidden"><ArrowLeft size={16} /></button>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--text-title)]">{contato.nome || telefone(contato.phone)}</h2>
              <p className="text-[11px] text-[var(--muted-foreground)]">{telefone(contato.phone)}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                <Janela contato={contato} className={ETIQUETA_MENOR} />
                {contato.ia_estado && !contato.assumido_por && <Etiqueta tom={IA_TOM[contato.ia_estado]} className={ETIQUETA_MENOR}>IA: {IA_ESTADO_ROTULO[contato.ia_estado].toLowerCase()}</Etiqueta>}
                {contato.ia_pagamento === "confirmado" && <Etiqueta tom="verde" className={ETIQUETA_MENOR}>Pagamento confirmado</Etiqueta>}
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Botao
              tamanho="icone"
              className="!h-9 !w-9 sm:!h-7 sm:!w-7"
              icone={<IdCard size={15} />}
              disabled={!lead}
              onClick={() => setJanelaDoLead(true)}
              aria-label="Abrir o lead: mover de etapa, lembrete, etiquetas e notas"
              title={lead ? "Abrir o lead: mover de etapa, lembrete, etiquetas e notas" : "Este contato ainda não é um lead no CRM"}
            />
            {contato.assumido_por ? (
              <Botao className={BOTAO_MENOR} icone={<Undo2 size={12} />} disabled={ocupado} onClick={() => void acao("devolver", "Devolvido ao automático")} title="Devolver ao automático">Devolver</Botao>
            ) : (
              <Botao variante="sucesso" className={BOTAO_MENOR} icone={<Hand size={12} />} disabled={ocupado} onClick={() => void acao("assumir", "Atendimento assumido: as automações pararam para este contato")} title="Assumir atendimento">Assumir</Botao>
            )}
          </div>
        </div>
        {contato.ia_pagamento && PAGAMENTO_FAIXA[contato.ia_pagamento] && contato.ia_pagamento !== "confirmado" && (
          <div className="-mt-1 flex flex-wrap items-center gap-2 rounded-xl px-3 py-2" style={{ background: "var(--hover)", boxShadow: `inset 2px 0 0 ${PAGAMENTO_FAIXA[contato.ia_pagamento].cor}, inset 0 0 0 1px var(--border)` }}>
            <p className="min-w-0 flex-1 text-xs leading-5 text-[var(--muted-foreground)]"><span className="font-semibold text-[var(--text-title)]">{PAGAMENTO_FAIXA[contato.ia_pagamento].titulo}.</span> {PAGAMENTO_FAIXA[contato.ia_pagamento].texto}</p>
            <Botao variante="sucesso" className={BOTAO_MENOR} disabled={ocupado} onClick={() => void acao("pagamento_confirmar", "Pagamento confirmado")}>Pagamento confirmado</Botao>
            {contato.ia_pagamento === "em_validacao" && <Botao className={BOTAO_MENOR} disabled={ocupado} onClick={() => void acao("pagamento_recusar", "Marcado como não localizado")}>Não localizei</Botao>}
          </div>
        )}
        {contato.ia_pagamento === "em_validacao" && !perguntaAdiada && (
          <div className="lc-modal-backdrop fixed inset-0 z-[70] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="pergunta-pagamento" onClick={(e) => { if (e.target === e.currentTarget && !ocupado) setPerguntaAdiada(true); }}>
            <div className="lc-modal-panel w-full max-w-sm rounded-2xl p-5 text-[var(--text-title)]">
              <span className="grid h-10 w-10 place-items-center rounded-xl" style={{ background: "color-mix(in srgb, #22c55e 16%, transparent)", color: "#22c55e" }}><Wallet size={18} /></span>
              <h2 id="pergunta-pagamento" className="mt-3 text-base font-semibold">O pagamento de {contato.nome || lead?.nome || "este lead"} realmente entrou?</h2>
              <p className="mt-1.5 text-xs leading-5 text-[var(--muted-foreground)]">Ele avisou que pagou e está aguardando. Confira na sua conta antes de responder. Se entrou, o lead recebe a confirmação e o agendamento segue em seguida.</p>
              <div className="mt-4 flex flex-col gap-2">
                <Botao variante="sucesso" tamanho="md" className="w-full" carregando={ocupado} onClick={() => void acao("pagamento_confirmar", "Pagamento confirmado")}>Sim, entrou</Botao>
                <Botao tamanho="md" className="w-full" disabled={ocupado} onClick={() => void acao("pagamento_recusar", "Marcado como não localizado")}>Não entrou</Botao>
                <Botao variante="fantasma" tamanho="md" className="w-full" disabled={ocupado} onClick={() => setPerguntaAdiada(true)}>Ver a conversa antes</Botao>
              </div>
            </div>
          </div>
        )}
        {/* No celular os dados do lead ficam lá embaixo, depois da conversa: aqui vai o essencial. */}
        {lead && (
          <button type="button" onClick={() => setJanelaDoLead(true)} className="-mt-1 flex items-center gap-2 overflow-x-auto rounded-xl px-3 py-2 text-left text-xs xl:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ background: "var(--hover)", boxShadow: "inset 0 0 0 1px var(--border)" }}>
            <span className="shrink-0 font-semibold text-[var(--text-title)]">{lead.etapa || "Sem etapa"}</span>
            {lead.pipeline && <span className="shrink-0 text-[var(--muted-foreground)]">· {lead.pipeline}</span>}
            {lead.perfil && <span className="shrink-0 text-[var(--muted-foreground)]">· {PERFIL_ROTULO[lead.perfil] ?? lead.perfil}</span>}
            {lead.responsavel && <span className="shrink-0 text-[var(--muted-foreground)]">· {lead.responsavel}</span>}
          </button>
        )}
        {janelaDoLead && lead && (
          <JanelaDoLead
            leadId={lead.id}
            onFechar={() => {
              setJanelaDoLead(false);
              void carregar();
              onMudou();
            }}
          />
        )}

        <div className="wa-chat flex max-h-[56dvh] min-h-[260px] flex-col gap-2.5 overflow-y-auto rounded-2xl p-4 xl:max-h-none xl:flex-1">
          {dados.mensagens.length === 0 && <p className="wa-chat-meta m-auto text-xs">Nenhuma mensagem ainda.</p>}
          {dados.mensagens.map((m) => <Bolha key={m.id} m={m} />)}
          <div ref={fim} />
        </div>

        {contato.opt_out_at ? (
          <p className="rounded-xl px-3 py-2.5 text-xs leading-5" style={{ background: "rgba(127,29,29,.35)", color: "#fca5a5" }}>Este contato pediu para parar de receber mensagens. Nada mais sai para ele até ser reativado.</p>
        ) : aberta ? (
          <div className="space-y-2">
            <div className="relative">
              {barra !== null && (
                <div role="listbox" aria-label="Respostas rápidas" className="lc-glass-popover absolute bottom-full left-0 right-0 z-20 mb-2 max-h-64 overflow-y-auto rounded-2xl p-1.5">
                  {sugestoes.length === 0 ? (
                    <p className="px-3 py-3 text-xs leading-5 text-[var(--muted-foreground)]">{rapidas.length ? "Nenhuma resposta rápida com esse título." : "Você ainda não tem respostas rápidas. Crie em Modelos › Respostas rápidas."}</p>
                  ) : sugestoes.map((r, i) => (
                    <button key={r.id} type="button" role="option" aria-selected={i === marcada} onMouseEnter={() => setIndice(i)} onClick={() => usarRapida(r)} className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors" style={i === marcada ? { background: `color-mix(in srgb, ${VERDE} 16%, transparent)` } : undefined}>
                      <Zap size={13} aria-hidden="true" className="mt-0.5 shrink-0" style={{ color: VERDE }} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="truncate text-[13px] font-semibold text-[var(--text-title)]">{r.nome}</span>
                          {r.grupo && <span className="shrink-0 text-[10.5px] text-[var(--muted-foreground)]">{r.grupo}</span>}
                        </span>
                        <span className="block truncate text-xs text-[var(--muted-foreground)]">{r.corpo || r.midia_nome || "Arquivo"}</span>
                      </span>
                    </button>
                  ))}
                  {sugestoes.length > 0 && <p className="border-t border-[var(--border)] px-2.5 pb-1 pt-2 text-[10.5px] text-[var(--muted-foreground)]">↑ ↓ escolhe · Enter usa · Esc fecha</p>}
                </div>
              )}
              <Compositor corpo={corpo} midia={midia} onCorpo={(v) => { setCorpo(v); setIndice(0); }} onMidia={setMidia} linhas={2} placeholder="Escreva sua resposta, ou / para respostas rápidas" onTecla={teclaNoMenu} onEnviar={() => { if (!ocupado && (corpo.trim() || midia.midia_url)) void enviar(); }} />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--muted-foreground)]">Enter envia · Shift + Enter pula linha · / respostas rápidas</span>
              <Botao variante="sucesso" tamanho="md" icone={<Send size={14} />} carregando={ocupado} disabled={!corpo.trim() && !midia.midia_url} onClick={() => void enviar()}>Enviar</Botao>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs leading-5 text-[var(--muted-foreground)]">A janela de 24h está fechada. Até o lead escrever de novo, só é possível enviar um modelo aprovado pela Meta.</p>
            <div className="flex flex-wrap gap-2">
              <SearchPicker aria-label="Modelo aprovado" className="min-w-0 flex-1" value={modeloId} onChange={setModeloId} disabled={!aprovados.length}
                placeholder={aprovados.length ? "Escolha um modelo aprovado" : "Nenhum modelo aprovado ainda"} searchPlaceholder="Buscar modelo…"
                items={aprovados.map((m) => ({ id: m.id, label: m.nome }))} />
              <Botao variante="sucesso" tamanho="md" icone={<Send size={14} />} carregando={ocupado} disabled={!modeloId} onClick={() => void enviar()}>Enviar modelo</Botao>
            </div>
          </div>
        )}

        {dados.modo === "simulacao" && (
          <div className="rounded-xl border border-dashed border-[var(--border)] p-3">
            <p className="mb-2 text-[11px] font-semibold text-[var(--muted-foreground)]">Modo simulação: escreva aqui o que o lead responderia, para testar as automações e a janela de 24h.</p>
            <div className="flex flex-wrap gap-2">
              <input value={resposta} onChange={(e) => setResposta(e.target.value)} placeholder="Ex.: Quero saber mais" aria-label="Resposta simulada do lead" className={`${inputClass} min-w-0 flex-1`} />
              <Botao tamanho="md" disabled={ocupado || !resposta.trim()} onClick={() => void executar(async () => { await waApi(`/conversas/${id}`, "POST", { simular_resposta: resposta }); setResposta(""); })}>Simular resposta</Botao>
            </div>
          </div>
        )}
      </Cartao>

      </div>
      <div className="flex min-h-0 flex-col gap-3 xl:h-full xl:overflow-y-auto">
      {contato.ia_ficha && (
        <Cartao cor={VERDE} brilho={0.14} className="p-4">
          <h3 className="mb-1 text-sm font-semibold text-[var(--text-title)]">Ficha de qualificação</h3>
          {contato.ia_resumo && <p className="pb-2.5 text-xs leading-5 text-[var(--muted-foreground)]">{contato.ia_resumo}</p>}
          {fichaEmLinhas(contato.ia_ficha).map(([rotulo, valor]) => (
            <div key={rotulo} className="flex justify-between gap-3 border-t border-[var(--border)] py-2 text-xs">
              <span className="shrink-0 text-[var(--muted-foreground)]">{rotulo}</span>
              <span className="text-right text-[var(--text-title)]">{valor}</span>
            </div>
          ))}
          {contato.ia_motivo && <p className="border-t border-[var(--border)] pt-2.5 text-[11px] leading-4 text-[var(--muted-foreground)]">{contato.ia_motivo}</p>}
        </Cartao>
      )}
      <Cartao cor="#7c6fe8" brilho={0.14} className="p-4">
        <h3 className="mb-1 text-sm font-semibold text-[var(--text-title)]">Lead no CRM</h3>
        {!lead ? (
          <p className="border-t border-[var(--border)] py-4 text-xs text-[var(--muted-foreground)]">Este número não está ligado a um lead.</p>
        ) : (
          <>
            {[
              ["Pipeline", lead.pipeline ?? "–"],
              ["Etapa", lead.etapa ?? "–"],
              ["Perfil", lead.perfil ? PERFIL_ROTULO[lead.perfil] ?? lead.perfil : "–"],
              ["Origem", lead.origem ?? "–"],
              ["Responsável", lead.responsavel ?? "–"],
            ].map(([rotulo, valor]) => (
              <div key={rotulo} className="flex items-center justify-between gap-3 border-t border-[var(--border)] py-2.5 text-xs">
                <span className="text-[var(--muted-foreground)]">{rotulo}</span>
                <span className="truncate text-right text-[var(--text-title)]">{valor}</span>
              </div>
            ))}
            <Botao className="mt-2 w-full" href={crmNotificationUrl(lead.pipeline_id, lead.id)} icone={<ExternalLink size={13} />}>Abrir lead no CRM</Botao>
          </>
        )}
        <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] py-2.5 text-xs">
          <span className="text-[var(--muted-foreground)]">Contato veio de</span>
          <span className="truncate text-right text-[var(--text-title)]">{contato.opt_in_origem ?? "–"}</span>
        </div>
        {contato.opt_out_at ? (
          <Botao className="mt-1 w-full" disabled={ocupado} onClick={() => void acao("reativar", "Contato reativado")}>Reativar envios</Botao>
        ) : (
          <Botao variante="perigo" className="mt-1 w-full" disabled={ocupado} onClick={() => void acao("parar", "Contato marcado para não receber")}>Parar de enviar</Botao>
        )}
      </Cartao>
      <RespostasRapidas rapidas={rapidas} aberta={aberta && !contato.opt_out_at} onUsar={usarRapida} />
      </div>
    </div>
  );
}

/** Respostas rápidas por categoria: abre a categoria, clica na resposta e ela vai para a caixa de texto. */
function RespostasRapidas({ rapidas, aberta, onUsar }: { rapidas: WaModelo[]; aberta: boolean; onUsar: (r: WaModelo) => void }) {
  const [abertas, setAbertas] = useState<Record<string, boolean>>({});
  const nomes = Array.from(new Set(rapidas.map((r) => r.grupo || "Sem categoria"))).sort((a, b) => (a === "Sem categoria" ? 1 : b === "Sem categoria" ? -1 : a.localeCompare(b, "pt-BR")));
  return (
    <div className="min-h-[180px] xl:flex-1">
    <Cartao cor={VERDE} brilho={0.12} cheio className="flex flex-col p-4">
      <div className="mb-1 flex shrink-0 items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-title)]"><Zap size={14} style={{ color: VERDE }} aria-hidden="true" />Respostas rápidas</h3>
        <a href="/whatsapp?aba=modelos" className="text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--text-title)]">Gerenciar</a>
      </div>
      {rapidas.length === 0 ? (
        <p className="border-t border-[var(--border)] pt-3 text-xs leading-5 text-[var(--muted-foreground)]">Nenhuma ainda. Crie em Modelos › Respostas rápidas e organize por categoria, como Objeções.</p>
      ) : (
        <div className="min-h-0 overflow-y-auto xl:flex-1">
          {!aberta && <p className="pb-2 text-[11px] leading-4 text-[var(--muted-foreground)]">Disponíveis quando a janela de 24h estiver aberta.</p>}
          {nomes.map((nome) => {
            const itens = rapidas.filter((r) => (r.grupo || "Sem categoria") === nome);
            // Com uma categoria só, ela já vem aberta.
            const expandida = abertas[nome] ?? nomes.length === 1;
            return (
              <div key={nome} className="border-t border-[var(--border)]">
                <button type="button" aria-expanded={expandida} onClick={() => setAbertas((a) => ({ ...a, [nome]: !expandida }))} className="flex w-full items-center justify-between gap-2 py-2.5 text-left">
                  <span className="truncate text-xs font-semibold text-[var(--text-title)]">{nome}</span>
                  <span className="flex shrink-0 items-center gap-1.5 text-[11px] tabular-nums text-[var(--muted-foreground)]">{itens.length}<ChevronDown size={14} aria-hidden="true" className={`transition-transform ${expandida ? "rotate-180" : ""}`} /></span>
                </button>
                {expandida && (
                  <div className="space-y-1 pb-2.5">
                    {itens.map((r) => (
                      <button key={r.id} type="button" disabled={!aberta} onClick={() => onUsar(r)} title={aberta ? "Usar esta resposta" : "A janela de 24h está fechada"} className="block w-full rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[var(--hover)] disabled:cursor-not-allowed disabled:opacity-50" style={{ boxShadow: "inset 0 0 0 1px var(--border)" }}>
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-title)]"><span className="truncate">{r.nome}</span>{r.midia_url && <Paperclip size={11} aria-label="Com anexo" className="shrink-0 text-[var(--muted-foreground)]" />}</span>
                        <span className="mt-0.5 line-clamp-2 text-[11px] leading-4 text-[var(--muted-foreground)]">{r.corpo || r.midia_nome || "Arquivo"}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Cartao>
    </div>
  );
}
