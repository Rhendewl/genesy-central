"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, FileText, Hand, Search, Send, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { inputClass } from "@/components/membros/admin/shared";
import { crmNotificationUrl } from "@/lib/crm/notification-url";
import { janelaAberta, janelaRestanteMs } from "@/lib/whatsapp-central/rules";
import { fichaEmLinhas } from "@/lib/whatsapp-central/ia";
import { IA_ESTADO_ROTULO, PERFIL_ROTULO, type WaContato, type WaMensagem, type WaMidia } from "@/lib/whatsapp-central/types";
import { dataHora, duracao, telefone, waApi, type ConversaPayload } from "./api";
import { Cartao, Compositor, Etiqueta, VERDE, Vazio } from "./pecas";

const SEM_MIDIA: WaMidia = { midia_tipo: null, midia_url: null, midia_nome: null };
const FILTROS = [
  { id: "aguardando", rotulo: "Aguardando você" },
  { id: "qualificados", rotulo: "Qualificados pela IA" },
  { id: "automatico", rotulo: "No automático" },
  { id: "todas", rotulo: "Todas" },
] as const;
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
const ORIGEM_MSG: Record<string, string> = { disparo: "Disparo", automacao: "Automação", manual: "Você", ia: "IA" };
const IA_TOM = { ativa: "neutro", nutricao: "ambar", transferida: "verde" } as const;

function Janela({ contato }: { contato: Pick<WaContato, "last_inbound_at" | "opt_out_at"> }) {
  if (contato.opt_out_at) return <Etiqueta tom="vermelho">Pediu para parar</Etiqueta>;
  const agora = new Date();
  if (!janelaAberta(contato.last_inbound_at, agora)) return <Etiqueta>Janela fechada</Etiqueta>;
  return <Etiqueta tom="ambar">Janela fecha em {duracao(janelaRestanteMs(contato.last_inbound_at, agora))}</Etiqueta>;
}

export function Conversas() {
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]["id"]>("aguardando");
  const [busca, setBusca] = useState("");
  const [contatos, setContatos] = useState<WaContato[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [abertoId, setAbertoId] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const j = await waApi<{ contatos: WaContato[] }>(`/conversas?filtro=${filtro}&busca=${encodeURIComponent(busca)}`);
      setContatos(j.contatos);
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

  return (
    <div className="grid items-start gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
      <Cartao brilho={0} className={`p-3 ${abertoId ? "hidden lg:block" : ""}`}>
        <div className="flex flex-wrap gap-1.5 px-1 pb-2">
          {FILTROS.map((f) => (
            <button key={f.id} type="button" onClick={() => setFiltro(f.id)} aria-pressed={filtro === f.id} className="rounded-full px-2.5 py-1 text-[11px] font-semibold transition" style={filtro === f.id ? { background: `color-mix(in srgb, ${VERDE} 16%, transparent)`, color: "#4ade80" } : { color: "var(--muted-foreground)" }}>
              {f.rotulo}
            </button>
          ))}
        </div>
        <div className="relative mb-2">
          <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
          <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome ou número" aria-label="Buscar conversa" className={`${inputClass} h-9 w-full pl-8 text-xs`} />
        </div>
        <div className="max-h-[62vh] space-y-1 overflow-y-auto">
          {!contatos && !erro && <div className="h-24 animate-pulse rounded-xl bg-[var(--hover)]" />}
          {erro && <p className="px-2 py-6 text-center text-xs text-[var(--muted-foreground)]">{erro}</p>}
          {contatos?.length === 0 && <p className="px-2 py-8 text-center text-xs leading-5 text-[var(--muted-foreground)]">{filtro === "aguardando" ? "Ninguém aguardando resposta." : "Nenhuma conversa por aqui."}</p>}
          {contatos?.map((c) => (
            <button key={c.id} type="button" onClick={() => abrir(c.id)} className="flex w-full flex-col gap-1 rounded-xl p-3 text-left transition hover:bg-[var(--hover)]" style={abertoId === c.id ? { background: `color-mix(in srgb, ${VERDE} 12%, transparent)` } : undefined}>
              <span className="flex items-center justify-between gap-2">
                <span className="truncate text-[13px] font-semibold text-[var(--text-title)]">{c.nome || telefone(c.phone)}</span>
                <span className="shrink-0 text-[11px] text-[var(--muted-foreground)]">{dataHora(c.ultima_em)}</span>
              </span>
              <span className="truncate text-xs text-[var(--muted-foreground)]">{c.ultima_previa || "Sem mensagens"}</span>
              <span className="flex flex-wrap items-center gap-1.5">
                <Janela contato={c} />
                {c.nao_lidas > 0 && <Etiqueta tom="verde">{c.nao_lidas} {c.nao_lidas === 1 ? "nova" : "novas"}</Etiqueta>}
                {c.assumido_por && <Etiqueta tom="azul">Com uma pessoa</Etiqueta>}
                {c.ia_estado && !c.assumido_por && <Etiqueta tom={IA_TOM[c.ia_estado]}>{c.ia_estado === "transferida" ? "Qualificado: aguarda você" : `IA: ${IA_ESTADO_ROTULO[c.ia_estado].toLowerCase()}`}</Etiqueta>}
              </span>
            </button>
          ))}
        </div>
      </Cartao>
      {abertoId ? (
        <Conversa key={abertoId} id={abertoId} onVoltar={() => abrir(null)} onMudou={() => void carregar()} />
      ) : (
        <div className="hidden lg:block">
          <Vazio titulo="Escolha uma conversa" texto="As respostas dos leads chegam aqui. Quando alguém responde, a automação para e você pode assumir o atendimento." />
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
      <div className="max-w-[78%] px-3 py-2 text-[13px] leading-[1.45] text-[#e9edef]" style={{ background: saida ? "#144d37" : "#1f2c34", borderRadius: saida ? "12px 4px 12px 12px" : "4px 12px 12px 12px", opacity: apagada ? 0.55 : 1 }}>
        {m.midia_url &&
          (m.midia_tipo === "imagem" ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.midia_url} alt="" className="mb-2 max-h-52 rounded-lg object-cover" />
          ) : (
            <a href={m.midia_url} target="_blank" rel="noreferrer" className="mb-2 flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-[#e9edef]" style={{ background: "rgba(0,0,0,.25)" }}>
              <FileText size={14} />
              <span className="truncate">{m.midia_nome ?? "Arquivo"}</span>
            </a>
          ))}
        {m.corpo && <p className="whitespace-pre-wrap break-words">{m.corpo}</p>}
      </div>
      <span className="mt-1 text-[10px] text-[#8696a0]">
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

  if (!dados) return erro ? <Cartao className="p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</Cartao> : <div className="lc-card h-72 animate-pulse rounded-2xl" />;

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
    await waApi(`/conversas/${id}`, "PATCH", { acao: a });
    toast.success(ok);
  });

  return (
    <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_250px]">
      <Cartao brilho={0} className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" onClick={onVoltar} aria-label="Voltar à lista" className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)] lg:hidden"><ArrowLeft size={16} /></button>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold text-[var(--text-title)]">{contato.nome || telefone(contato.phone)}</h2>
              <p className="text-[11px] text-[var(--muted-foreground)]">{telefone(contato.phone)}</p>
            </div>
            <Janela contato={contato} />
            {contato.ia_estado && !contato.assumido_por && <Etiqueta tom={IA_TOM[contato.ia_estado]}>IA: {IA_ESTADO_ROTULO[contato.ia_estado].toLowerCase()}</Etiqueta>}
          </div>
          {contato.assumido_por ? (
            <Botao icone={<Undo2 size={13} />} disabled={ocupado} onClick={() => void acao("devolver", "Devolvido ao automático")}>Devolver ao automático</Botao>
          ) : (
            <Botao variante="sucesso" icone={<Hand size={13} />} disabled={ocupado} onClick={() => void acao("assumir", "Atendimento assumido: as automações pararam para este contato")}>Assumir atendimento</Botao>
          )}
        </div>

        <div className="flex max-h-[52vh] min-h-[220px] flex-col gap-2.5 overflow-y-auto rounded-2xl p-4" style={{ background: "#0b141a" }}>
          {dados.mensagens.length === 0 && <p className="m-auto text-xs text-[#8696a0]">Nenhuma mensagem ainda.</p>}
          {dados.mensagens.map((m) => <Bolha key={m.id} m={m} />)}
          <div ref={fim} />
        </div>

        {contato.opt_out_at ? (
          <p className="rounded-xl px-3 py-2.5 text-xs leading-5" style={{ background: "rgba(127,29,29,.35)", color: "#fca5a5" }}>Este contato pediu para parar de receber mensagens. Nada mais sai para ele até ser reativado.</p>
        ) : aberta ? (
          <div className="space-y-2">
            {rapidas.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {rapidas.slice(0, 6).map((r) => (
                  <button key={r.id} type="button" onClick={() => { setCorpo(r.corpo); setMidia({ midia_tipo: r.midia_tipo, midia_url: r.midia_url, midia_nome: r.midia_nome }); }} className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-[var(--text-title)] transition hover:brightness-125" style={{ background: "color-mix(in srgb, var(--text-title) 8%, transparent)" }}>
                    {r.nome}
                  </button>
                ))}
              </div>
            )}
            <Compositor corpo={corpo} midia={midia} onCorpo={setCorpo} onMidia={setMidia} linhas={2} placeholder="Escreva sua resposta" onEnviar={() => { if (!ocupado && (corpo.trim() || midia.midia_url)) void enviar(); }} />
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--muted-foreground)]">Enter envia · Shift + Enter pula linha</span>
              <Botao variante="sucesso" tamanho="md" icone={<Send size={14} />} carregando={ocupado} disabled={!corpo.trim() && !midia.midia_url} onClick={() => void enviar()}>Enviar</Botao>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs leading-5 text-[var(--muted-foreground)]">A janela de 24h está fechada. Até o lead escrever de novo, só é possível enviar um modelo aprovado pela Meta.</p>
            <div className="flex flex-wrap gap-2">
              <select value={modeloId} onChange={(e) => setModeloId(e.target.value)} aria-label="Modelo aprovado" className={`${inputClass} min-w-0 flex-1`}>
                <option value="">{aprovados.length ? "Escolha um modelo aprovado" : "Nenhum modelo aprovado ainda"}</option>
                {aprovados.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}
              </select>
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

      <div className="space-y-4">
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
      </div>
    </div>
  );
}
