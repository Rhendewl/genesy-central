"use client";

import { SearchPicker } from "@/components/ui/SearchPicker";
import { useEffect, useMemo, useRef, useState } from "react";
import { FileText, MessageSquarePlus, RotateCcw, Send, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { Field, inputClass, textareaClass } from "@/components/membros/admin/shared";
import { fichaEmLinhas } from "@/lib/whatsapp-central/ia";
import { WA_IA_FICHA_VAZIA, type WaIaConfig, type WaIaDecisao, type WaIaFicha, type WaIaResposta } from "@/lib/whatsapp-central/types";
import { numero, waApi, type Opcoes } from "./api";
import { Cartao, Etiqueta, SeletorMultiplo, VERDE, type Tom } from "./pecas";
import { ProdutosDaIa, type ProdutoDaTela } from "./ProdutosDaIa";

interface IaPayload { config: WaIaConfig; pendencias: string[]; tem_chave: boolean; modelo: string; numeros: { em_qualificacao: number; em_nutricao: number; com_pessoa: number } }
interface Fala { de: "lead" | "nos"; texto: string }
const PERFIS_QUALIFICAVEIS = [{ id: "imobiliaria", nome: "Imobiliária" }, { id: "construtora", nome: "Construtora/Incorporadora" }, { id: "corretor", nome: "Corretor" }] as const;

const DECISAO: Record<WaIaDecisao, { rotulo: string; tom: Tom; efeito: string }> = {
  continuar: { rotulo: "Segue conversando", tom: "neutro", efeito: "Ainda falta confirmar algum critério." },
  qualificado: { rotulo: "Qualificado", tom: "verde", efeito: "Na conversa real: move o lead para a etapa de qualificado, grava a ficha no CRM, avisa você e ela para de responder." },
  nao_qualificado: { rotulo: "Não qualificado", tom: "ambar", efeito: "Na conversa real: fica em nutrição. Ela segue tirando dúvidas, sem oferecer reunião, e ninguém é avisado." },
  encaminhar: { rotulo: "Passar para a equipe", tom: "azul", efeito: "Na conversa real: avisa você e ela para de responder (cliente atual, reclamação ou assunto que não é venda)." },
};

function Secao({ titulo, texto, children }: { titulo: string; texto?: string; children: React.ReactNode }) {
  return (
    <Cartao brilho={0} className="space-y-4 p-5">
      <div>
        <h2 className="text-sm font-semibold text-[var(--text-title)]">{titulo}</h2>
        {texto && <p className="mt-1 text-[11px] leading-4 text-[var(--muted-foreground)]">{texto}</p>}
      </div>
      {children}
    </Cartao>
  );
}

/** Quanto tempo ela "digita" cada mensagem no teste, como numa conversa de verdade. */
const tempoDeDigitacao = (texto: string) => Math.min(3200, 500 + texto.length * 22);

function Simulador({ config, produtos }: { config: WaIaConfig; produtos: ProdutoDaTela[] }) {
  // Linha do teste: "" é o serviço mensal; um produto simula o lead que respondeu a um disparo com esse objetivo.
  const [linhaInicial, setLinhaInicial] = useState("");
  const [linha, setLinha] = useState<string | null>(null);
  const [continua, setContinua] = useState(false);
  // Produto com pagamento antes de marcar: onde o pagamento do lead de teste está.
  const [pagamento, setPagamento] = useState<string | null>(null);
  const vendaveis = produtos.filter((p) => p.ativo && !p.pendencias.length);
  const [falas, setFalas] = useState<Fala[]>([]);
  const [ficha, setFicha] = useState<WaIaFicha>(WA_IA_FICHA_VAZIA);
  const [ultima, setUltima] = useState<WaIaResposta | null>(null);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fim.current?.scrollIntoView({ block: "nearest" });
  }, [falas, pensando]);

  function recomecar() {
    setFalas([]);
    setFicha(WA_IA_FICHA_VAZIA);
    setUltima(null);
    setTexto("");
    setLinha(null);
    setContinua(false);
    setPagamento(null);
  }

  /** Manda a fala do lead (ou, sem fala, só o resultado da conferência do pagamento) e mostra a resposta dela. */
  async function enviar(falaDoLead?: string, pagamentoConferido?: "confirmado" | "nao_localizado") {
    const mensagem = (falaDoLead ?? (pagamentoConferido ? "" : texto)).trim();
    if ((!mensagem && !pagamentoConferido) || pensando) return;
    const conversa: Fala[] = mensagem ? [...falas, { de: "lead", texto: mensagem }] : falas;
    setFalas(conversa);
    if (!falaDoLead && !pagamentoConferido) setTexto("");
    setPensando(true);
    try {
      const produtoId = falas.length ? linha : linhaInicial || null;
      const j = await waApi<{ resposta: WaIaResposta; continua?: boolean; pagamento?: string | null }>("/ia/testar", "POST", { config, falas: conversa, ficha, nome: "Marina", nutricao: ultima?.decisao === "nao_qualificado", produto_id: produtoId, pagamento: pagamentoConferido ?? pagamento });
      // As mensagens entram uma a uma, com o tempo de quem digita.
      let mostradas = conversa;
      for (const m of j.resposta.mensagens) {
        await new Promise((r) => setTimeout(r, tempoDeDigitacao(m)));
        mostradas = [...mostradas, { de: "nos" as const, texto: m }];
        setFalas(mostradas);
      }
      setFicha(j.resposta.ficha);
      setUltima(j.resposta);
      setLinha(j.resposta.linha ?? null);
      setContinua(Boolean(j.continua));
      setPagamento(j.pagamento ?? null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "A IA não respondeu");
      setFalas(falas);
      if (!falaDoLead && !pagamentoConferido) setTexto(mensagem);
    } finally {
      setPensando(false);
    }
  }

  const decisao = ultima ? DECISAO[ultima.decisao] : null;
  // Com a agenda ligada ela segue na conversa até o lead escolher o horário.
  const parou = ultima?.decisao === "encaminhar" || (ultima?.decisao === "qualificado" && !continua);
  const nomeDaLinha = linha ? produtos.find((p) => p.id === linha)?.nome ?? "Produto" : "Serviço mensal";

  return (
    <Cartao cor={VERDE} brilho={0.16} className="flex flex-col p-4 lg:sticky lg:top-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-title)]">Testar a {config.nome}</h2>
          <p className="mt-1 text-[11px] leading-4 text-[var(--muted-foreground)]">Escreva como se fosse o lead. Usa o que está na tela, mesmo sem salvar. Nada é enviado nem gravado.</p>
        </div>
        <Botao variante="fantasma" icone={<RotateCcw size={13} />} disabled={!falas.length || pensando} onClick={recomecar}>Recomeçar</Botao>
      </div>
      {vendaveis.length > 0 && (
        <label className="mb-3 flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
          <span className="shrink-0">O lead chega por</span>
          <select aria-label="Linha do teste" value={linhaInicial} disabled={falas.length > 0} onChange={(e) => setLinhaInicial(e.target.value)} className={`${inputClass} !h-8 min-w-0 flex-1`}>
            <option value="">Conversa comum (serviço mensal)</option>
            {vendaveis.map((p) => <option key={p.id} value={p.id}>Disparo com objetivo: {p.nome}</option>)}
          </select>
        </label>
      )}
      <div className="flex h-[340px] flex-col gap-2 overflow-y-auto rounded-2xl p-3" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }} aria-live="polite">
        {!falas.length && <p className="m-auto max-w-[240px] text-center text-xs leading-5 text-[var(--muted-foreground)]">Comece com algo como &ldquo;Oi, vi o anúncio de vocês&rdquo; e responda às perguntas dela.</p>}
        {falas.map((f, i) => (
          <div key={i} className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-[13px] leading-5 ${f.de === "lead" ? "self-start" : "self-end"}`} style={f.de === "lead" ? { background: "color-mix(in srgb, var(--text-title) 9%, transparent)", color: "var(--text-title)" } : { background: `color-mix(in srgb, ${VERDE} 22%, transparent)`, color: "var(--text-title)" }}>
            {f.texto}
          </div>
        ))}
        {pensando && <div className="self-end rounded-2xl px-3 py-2 text-xs text-[var(--muted-foreground)]" style={{ background: `color-mix(in srgb, ${VERDE} 12%, transparent)` }}>{config.nome} está digitando…</div>}
        <div ref={fim} />
      </div>
      {!parou && pagamento && pagamento !== "confirmado" && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] px-3 py-2">
          <span className="min-w-0 flex-1 text-[11px] leading-4 text-[var(--muted-foreground)]">{pagamento === "em_validacao" ? "O lead avisou que pagou. Na conversa real você recebe a notificação e responde se o valor entrou:" : "Ela está aguardando o pagamento. Escreva que pagou ou simule o comprovante:"}</span>
          {pagamento === "em_validacao" ? (
            <>
              <Botao variante="sucesso" disabled={pensando} onClick={() => void enviar(undefined, "confirmado")}>Pagamento confirmado</Botao>
              <Botao variante="fantasma" disabled={pensando} onClick={() => void enviar(undefined, "nao_localizado")}>Não localizei</Botao>
            </>
          ) : (
            <Botao variante="fantasma" disabled={pensando} onClick={() => void enviar("[imagem]")}>Mandar comprovante</Botao>
          )}
        </div>
      )}
      {parou ? (
        <p className="mt-3 text-xs leading-5 text-[var(--muted-foreground)]">Neste ponto ela para de responder e uma pessoa assume. Recomece para testar outro caso.</p>
      ) : (
        <div className="mt-3 flex gap-2">
          <input value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void enviar(); } }} placeholder="Mensagem do lead" aria-label="Mensagem do lead" maxLength={1000} className={`${inputClass} min-w-0 flex-1`} />
          <Botao variante="sucesso" tamanho="md" icone={<Send size={14} />} carregando={pensando} disabled={!texto.trim()} onClick={() => void enviar()}>Enviar</Botao>
        </div>
      )}
      {ultima && decisao && (
        <div className="mt-4 border-t border-[var(--border)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[var(--text-title)]">Decisão dela</span>
            <Etiqueta tom={decisao.tom}>{linha && ultima.decisao === "qualificado" ? "Aceitou o produto" : decisao.rotulo}</Etiqueta>
            {vendaveis.length > 0 && <Etiqueta tom="azul">Linha: {nomeDaLinha}</Etiqueta>}
          </div>
          <p className="mt-1.5 text-[11px] leading-4 text-[var(--muted-foreground)]">{linha && ultima.decisao === "qualificado" ? (pagamento && pagamento !== "confirmado" ? "Ela segue na conversa até o lead avisar que pagou e você confirmar. Só depois fala de horário." : continua ? "Ela segue na conversa para o lead escolher o horário. No teste nada é marcado." : "Na conversa real: avisa você para combinar horário e pagamento, e ela para de responder.") : ultima.decisao === "qualificado" && continua ? "Ela segue na conversa para o lead escolher o horário da reunião. No teste nada é marcado." : decisao.efeito}</p>
          {ultima.reuniao && <p className="mt-1.5 text-[11px] font-medium leading-4 text-[var(--text-title)]">Na conversa real ela marcaria agora: {ultima.reuniao.inicio.replace("T", " às ")} ({ultima.reuniao.formato === "meet" ? "Google Meet" : "presencial"}).</p>}
          {ultima.motivo && <p className="mt-1.5 text-[11px] leading-4 text-[var(--muted-foreground)]">Motivo: {ultima.motivo}</p>}
          <div className="mt-2">
            {fichaEmLinhas(ultima.ficha).map(([rotulo, valor]) => (
              <div key={rotulo} className="flex justify-between gap-3 border-t border-[var(--border)] py-1.5 text-xs">
                <span className="shrink-0 text-[var(--muted-foreground)]">{rotulo}</span>
                <span className="text-right text-[var(--text-title)]">{valor}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Cartao>
  );
}

interface DocumentosPayload { documentos: { id: string; nome: string; tipo: string; caracteres: number; ativo: boolean }[]; em_uso: number; limite: number }

/** Arquivos .md, .txt e .pdf que ela lê antes de cada resposta. O texto é extraído no envio. */
function Documentos() {
  const [dados, setDados] = useState<DocumentosPayload | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    waApi<DocumentosPayload>("/ia/documentos").then(setDados).catch(() => setDados({ documentos: [], em_uso: 0, limite: 0 }));
  }, []);

  async function enviar(arquivos: FileList | null) {
    if (!arquivos?.length) return;
    setOcupado(true);
    try {
      for (const arquivo of Array.from(arquivos)) {
        const corpo = new FormData();
        corpo.append("arquivo", arquivo);
        const r = await fetch("/api/whatsapp-central/ia/documentos", { method: "POST", body: corpo });
        const j = (await r.json().catch(() => ({}))) as DocumentosPayload & { error?: string };
        if (!r.ok) throw new Error(`${arquivo.name}: ${j.error ?? "não foi possível enviar"}`);
        setDados(j);
      }
      toast.success("Documento lido e guardado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar");
    } finally {
      setOcupado(false);
      if (campo.current) campo.current.value = "";
    }
  }
  async function mudar(acao: () => Promise<DocumentosPayload>) {
    setOcupado(true);
    try {
      setDados(await acao());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    } finally {
      setOcupado(false);
    }
  }

  const uso = dados && dados.limite ? Math.min(100, Math.round((dados.em_uso / dados.limite) * 100)) : 0;
  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--text-title)]">Documentos de referência</span>
        <Botao icone={<Upload size={13} />} carregando={ocupado} onClick={() => campo.current?.click()}>Enviar .md, .txt ou .pdf</Botao>
        <input ref={campo} type="file" accept=".md,.markdown,.txt,.pdf,text/markdown,text/plain,application/pdf" multiple className="hidden" onChange={(e) => void enviar(e.target.files)} />
      </div>
      <p className="mb-2 text-[11px] leading-4 text-[var(--muted-foreground)]">Apresentações, tabelas de serviço, roteiros, perguntas frequentes. O texto é lido do arquivo no envio; PDF escaneado (só imagem) não funciona. Ela relê tudo a cada resposta, então quanto mais texto, maior o custo por mensagem.</p>
      {!dados ? (
        <div className="h-12 animate-pulse rounded-xl bg-[var(--hover)]" />
      ) : dados.documentos.length === 0 ? (
        <p className="rounded-xl px-3 py-4 text-center text-xs text-[var(--muted-foreground)]" style={{ boxShadow: "inset 0 0 0 1px var(--border)" }}>Nenhum documento enviado.</p>
      ) : (
        <>
          <ul className="space-y-1.5">
            {dados.documentos.map((d) => (
              <li key={d.id} className="flex items-center gap-3 rounded-xl px-3 py-2" style={{ boxShadow: "inset 0 0 0 1px var(--border)", opacity: d.ativo ? 1 : 0.6 }}>
                <FileText size={15} aria-hidden="true" className="shrink-0 text-[var(--muted-foreground)]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-[var(--text-title)]">{d.nome}</span>
                  <span className="block text-[11px] text-[var(--muted-foreground)]">{numero(d.caracteres)} caracteres · {d.ativo ? "ela lê" : "desativado"}</span>
                </span>
                <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
                  <input type="checkbox" checked={d.ativo} disabled={ocupado} onChange={(e) => void mudar(() => waApi<DocumentosPayload>("/ia/documentos", "PATCH", { id: d.id, ativo: e.target.checked }))} />
                  Usar
                </label>
                <Botao variante="fantasma" tamanho="icone" aria-label={`Remover ${d.nome}`} disabled={ocupado} icone={<Trash2 size={14} />} onClick={() => void mudar(() => waApi<DocumentosPayload>(`/ia/documentos?id=${d.id}`, "DELETE"))} />
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--muted-foreground)]">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, var(--text-title) 8%, transparent)" }} role="img" aria-label={`${uso}% do espaço de leitura usado`}>
              <div className="h-full rounded-full" style={{ width: `${uso}%`, background: uso > 85 ? "#f59e0b" : VERDE }} />
            </div>
            <span className="tabular-nums">{numero(dados.em_uso)} de {numero(dados.limite)} caracteres</span>
          </div>
        </>
      )}
    </div>
  );
}

interface ObservacoesPayload { observacoes: { id: string; texto: string; created_at: string }[]; limite: number }

/** Correções que o dono vai deixando: erros e tom errado vistos nos atendimentos. Ela lê antes de cada resposta. */
function Observacoes({ nome }: { nome: string }) {
  const [dados, setDados] = useState<ObservacoesPayload | null>(null);
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const fim = useRef<HTMLDivElement>(null);

  useEffect(() => {
    waApi<ObservacoesPayload>("/ia/observacoes").then(setDados).catch(() => setDados({ observacoes: [], limite: 0 }));
  }, []);
  useEffect(() => {
    fim.current?.scrollIntoView({ block: "nearest" });
  }, [dados?.observacoes.length]);

  async function registrar() {
    const t = texto.trim();
    if (t.length < 5 || ocupado) return;
    setOcupado(true);
    try {
      setDados(await waApi<ObservacoesPayload>("/ia/observacoes", "POST", { texto: t }));
      setTexto("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível registrar");
    } finally {
      setOcupado(false);
    }
  }
  async function remover(id: string) {
    setOcupado(true);
    try {
      setDados(await waApi<ObservacoesPayload>(`/ia/observacoes?id=${id}`, "DELETE"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível remover");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Secao titulo={`Observações para a ${nome}`} texto="Viu um erro ou um tom errado num atendimento? Escreva aqui, como num recado. Cada observação vale a partir da próxima resposta dela e fica valendo até você remover.">
      <div className="flex max-h-72 min-h-[120px] flex-col gap-2 overflow-y-auto rounded-2xl p-3" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
        {!dados ? (
          <div className="h-10 animate-pulse rounded-xl bg-[var(--hover)]" />
        ) : dados.observacoes.length === 0 ? (
          <p className="m-auto max-w-sm text-center text-xs leading-5 text-[var(--muted-foreground)]">Nenhuma observação ainda. Exemplos: &ldquo;Não chame o lead de querido.&rdquo; &ldquo;Quando perguntarem de prazo, diga que depende do diagnóstico.&rdquo;</p>
        ) : dados.observacoes.map((o) => (
          <div key={o.id} className="group flex max-w-[92%] items-start gap-2 self-end">
            <button type="button" aria-label="Remover observação" disabled={ocupado} onClick={() => void remover(o.id)} className="mt-1 rounded-lg p-1 text-[var(--muted-foreground)] opacity-60 transition hover:bg-[var(--hover)] hover:text-[var(--text-title)] hover:opacity-100"><Trash2 size={13} /></button>
            <div className="rounded-2xl rounded-tr-md px-3 py-2 text-[13px] leading-5 text-[var(--text-title)]" style={{ background: `color-mix(in srgb, ${VERDE} 16%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${VERDE} 26%, transparent)` }}>
              <p className="whitespace-pre-wrap break-words">{o.texto}</p>
              <p className="mt-1 text-[10px] text-[var(--muted-foreground)]">{new Date(o.created_at).toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza", day: "2-digit", month: "2-digit" })} · ela lê antes de cada resposta</p>
            </div>
          </div>
        ))}
        <div ref={fim} />
      </div>
      <div className="flex items-end gap-2">
        <textarea value={texto} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void registrar(); } }} rows={2} maxLength={800} placeholder={`Recado para a ${nome}: o que ela errou e como deve fazer`} aria-label="Nova observação" className={`${textareaClass} min-w-0 flex-1`} />
        <Botao variante="sucesso" tamanho="md" icone={<MessageSquarePlus size={14} />} carregando={ocupado} disabled={texto.trim().length < 5} onClick={() => void registrar()}>Registrar</Botao>
      </div>
    </Secao>
  );
}

export function Ia() {
  const [dados, setDados] = useState<IaPayload | null>(null);
  const [config, setConfig] = useState<WaIaConfig | null>(null);
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null);
  const [pipelineId, setPipelineId] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [produtos, setProdutos] = useState<ProdutoDaTela[]>([]);

  useEffect(() => {
    Promise.all([waApi<IaPayload>("/ia"), waApi<Opcoes>("/opcoes")])
      .then(([ia, op]) => {
        setDados(ia);
        setConfig(ia.config);
        setOpcoes(op);
        const usada = op.pipelines.find((p) => p.etapas.some((e) => ia.config.stage_ids.includes(e.id) || e.id === ia.config.stage_qualificado_id));
        setPipelineId(usada?.id ?? op.pipelines[0]?.id ?? "");
      })
      .catch((e) => setErro(e instanceof Error ? e.message : "Erro ao carregar"));
  }, []);

  const etapas = useMemo(() => opcoes?.pipelines.find((p) => p.id === pipelineId)?.etapas ?? [], [opcoes, pipelineId]);
  const mudar = <K extends keyof WaIaConfig>(campo: K, valor: WaIaConfig[K]) => setConfig((c) => (c ? { ...c, [campo]: valor } : c));

  function trocarPipeline(id: string) {
    setPipelineId(id);
    setConfig((c) => (c ? { ...c, stage_ids: [], stage_em_contato_id: null, stage_qualificado_id: null, stage_nutricao_id: null } : c));
  }

  async function salvar(ativa?: boolean) {
    if (!config) return;
    setSalvando(true);
    try {
      const j = await waApi<{ config: WaIaConfig; pendencias: string[] }>("/ia", "PUT", { ...config, ativa: ativa ?? config.ativa });
      setConfig(j.config);
      setDados((d) => (d ? { ...d, config: j.config, pendencias: j.pendencias } : d));
      toast.success(ativa === true ? `${j.config.nome} está atendendo` : ativa === false ? `${j.config.nome} foi desligada` : "Atendimento salvo");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  if (erro) return <Cartao brilho={0} className="p-6 text-sm text-[var(--muted-foreground)]">{erro}</Cartao>;
  if (!config || !dados || !opcoes) return <Cartao brilho={0} className="p-6 text-sm text-[var(--muted-foreground)]">Carregando…</Cartao>;

  const seletorEtapa = (rotulo: string, campo: "stage_em_contato_id" | "stage_qualificado_id" | "stage_nutricao_id", vazio: string, dica: string) => (
    <Field label={rotulo} hint={dica}>
      <SearchPicker aria-label={rotulo} value={config[campo] ?? ""} onChange={(v) => mudar(campo, v || null)} allOption={{ label: vazio, value: "" }}
        searchPlaceholder="Buscar etapa…" items={etapas.map((e) => ({ id: e.id, label: e.nome }))} />
    </Field>
  );
  const valor = (campo: "servico_minimo" | "servico_maximo") => (
    <input type="number" min={0} step={1} value={config[campo]} onChange={(e) => mudar(campo, Number(e.target.value) || 0)} className={`${inputClass} w-full`} />
  );

  return (
    <div className="space-y-4">
      <Cartao cor={config.ativa ? VERDE : "#94a3b8"} brilho={0.18} className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[var(--text-title)]">Atendimento por IA</h2>
            {config.ativa ? <Etiqueta tom="verde">Ligado</Etiqueta> : <Etiqueta>Desligado</Etiqueta>}
          </div>
          <p className="mt-1 max-w-xl text-xs leading-5 text-[var(--muted-foreground)]">
            {config.nome} responde quem escreve, qualifica e só passa para você quem tem chance real de reunião.
            {dados.numeros.em_qualificacao + dados.numeros.em_nutricao + dados.numeros.com_pessoa > 0 && ` Hoje: ${numero(dados.numeros.em_qualificacao)} em qualificação, ${numero(dados.numeros.em_nutricao)} em nutrição, ${numero(dados.numeros.com_pessoa)} com uma pessoa.`}
          </p>
          {!config.ativa && dados.pendencias.length > 0 && (
            <ul className="mt-2 space-y-0.5 text-[11px] leading-4" style={{ color: "#fcd34d" }}>
              {dados.pendencias.map((p) => <li key={p}>{p}</li>)}
            </ul>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Botao tamanho="md" carregando={salvando} onClick={() => void salvar()}>Salvar</Botao>
          {config.ativa ? (
            <Botao variante="perigo" tamanho="md" disabled={salvando} onClick={() => void salvar(false)}>Desligar</Botao>
          ) : (
            <Botao variante="sucesso" tamanho="md" disabled={salvando} onClick={() => void salvar(true)}>Salvar e ligar</Botao>
          )}
        </div>
      </Cartao>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
        <div className="space-y-4">
          <Secao titulo="Quem ela é" texto="Ela não é treinada uma vez: a cada resposta lê o que está escrito aqui. Mudou o texto, mudou o atendimento.">
            <div className="grid gap-4 sm:grid-cols-[160px_minmax(0,1fr)]">
              <Field label="Nome"><input value={config.nome} onChange={(e) => mudar("nome", e.target.value)} maxLength={40} className={`${inputClass} w-full`} /></Field>
              <Field label="Como se apresenta" hint="Se o lead perguntar diretamente se é um robô, ela não nega: diz que é da equipe e que uma pessoa entra quando for o caso."><input value={config.apresentacao} onChange={(e) => mudar("apresentacao", e.target.value)} maxLength={160} className={`${inputClass} w-full`} /></Field>
            </div>
            <Field label="Quem ela é" hint="Texto livre: a história dela, o papel na equipe, há quanto tempo atende, o que ela conhece do mercado, o jeito dela. Ela lê isso antes de cada resposta."><textarea value={config.sobre} onChange={(e) => mudar("sobre", e.target.value)} rows={6} maxLength={6000} placeholder="Ex.: Gabi faz parte do time de relacionamento da Genesy e é o primeiro contato de quem chega pelo site. Conhece o dia a dia de imobiliárias e construtoras..." className={`${textareaClass} w-full`} /></Field>
            <Field label="Como falar" hint="Tom de voz, objetivo e o que ela nunca deve dizer."><textarea value={config.instrucoes} onChange={(e) => mudar("instrucoes", e.target.value)} rows={7} maxLength={6000} className={`${textareaClass} w-full`} /></Field>
          </Secao>

          <Secao titulo="O que ela sabe" texto="Ela só afirma o que estiver aqui. O que não souber, diz que vai confirmar com a equipe.">
            <Field label="Base de conhecimento" hint="Serviços, o que está incluso, como funciona o começo, perguntas frequentes e objeções."><textarea value={config.base_conhecimento} onChange={(e) => mudar("base_conhecimento", e.target.value)} rows={9} maxLength={20000} className={`${textareaClass} w-full`} /></Field>
            <Documentos />
          </Secao>

          <Observacoes nome={config.nome} />

          <ProdutosDaIa nomeDaIa={config.nome} onMudou={setProdutos} />

          <Secao titulo="Quem vai para uma pessoa" texto="Os três critérios precisam ser confirmados pelo próprio lead. Quem confere é a plataforma, não a IA: sem os três, o lead não é passado adiante. O mínimo de tráfego é o do perfil de cada lead.">
            <SeletorMultiplo rotulo="Perfis que qualificam" opcoes={[...PERFIS_QUALIFICAVEIS]} valor={config.perfis_qualificados} onChange={(v) => mudar("perfis_qualificados", v)} vazio="Escolha ao menos um" />
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-title)]">Tráfego pago mínimo por perfil (R$/mês)</span>
              <div className="grid gap-4 sm:grid-cols-3">
                {PERFIS_QUALIFICAVEIS.map((p) => {
                  const marcado = config.perfis_qualificados.includes(p.id);
                  return (
                    <Field key={p.id} label={p.nome} hint={marcado ? "Investe pelo menos isso em anúncios." : "Perfil não marcado acima: não qualifica."}>
                      <input type="number" min={0} step={1} disabled={!marcado} value={config.trafego_minimo_por_perfil[p.id]} onChange={(e) => mudar("trafego_minimo_por_perfil", { ...config.trafego_minimo_por_perfil, [p.id]: Number(e.target.value) || 0 })} className={`${inputClass} w-full disabled:opacity-50`} />
                    </Field>
                  );
                })}
              </div>
              <p className="mt-2 text-[11px] leading-4 text-[var(--muted-foreground)]">A Gabi pergunta o valor e anota o número. Quem compara com o mínimo do perfil é a plataforma: sem um número dito pelo lead, ninguém é passado adiante.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Serviço: de (R$/mês)">{valor("servico_minimo")}</Field>
              <Field label="Serviço: até (R$/mês)" hint="Faixa que ela informa ao lead.">{valor("servico_maximo")}</Field>
            </div>
          </Secao>

          <Secao titulo="Etapas do CRM" texto="Ela só responde leads que estão nas etapas marcadas. Saiu delas, a conversa é de uma pessoa.">
            {opcoes.pipelines.length > 1 && (
              <Field label="Pipeline">
                <SearchPicker aria-label="Pipeline" value={pipelineId} onChange={trocarPipeline} searchPlaceholder="Buscar pipeline…"
                  items={opcoes.pipelines.map((p) => ({ id: p.id, label: p.nome }))} />
              </Field>
            )}
            <SeletorMultiplo rotulo="Etapas em que ela atende" opcoes={etapas} valor={config.stage_ids} onChange={(v) => mudar("stage_ids", v)} vazio="Nenhuma" />
            <div className="grid gap-4 sm:grid-cols-3">
              {seletorEtapa("Ao começar a conversar", "stage_em_contato_id", "Não mover", "Precisa ser uma das etapas dela.")}
              {seletorEtapa("Lead qualificado vai para", "stage_qualificado_id", "Escolha a etapa", "Aqui ela para e você é avisado.")}
              {seletorEtapa("Não qualificado vai para", "stage_nutricao_id", "Fica onde está", "Segue recebendo os disparos.")}
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--text-title)]">
              <input type="checkbox" checked={config.atende_sem_lead} onChange={(e) => mudar("atende_sem_lead", e.target.checked)} />
              Responder também números que ainda não são lead no CRM
            </label>
          </Secao>

          <Secao titulo="Ritmo">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Pausa antes de responder (segundos)" hint="Espera o lead terminar de escrever. A resposta sai em até 1 minuto depois disso.">
                <input type="number" min={0} max={600} value={config.espera_segundos} onChange={(e) => mudar("espera_segundos", Number(e.target.value) || 0)} className={`${inputClass} w-full`} />
              </Field>
              <Field label="Máximo de respostas por contato em 24h" hint="Passou disso, ela para e você é avisado.">
                <input type="number" min={1} max={200} value={config.max_respostas_dia} onChange={(e) => mudar("max_respostas_dia", Number(e.target.value) || 1)} className={`${inputClass} w-full`} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-xs text-[var(--text-title)]">
              <input type="checkbox" checked={config.so_no_horario} onChange={(e) => mudar("so_no_horario", e.target.checked)} />
              Responder só dentro do horário de envio (em Contatos e regras)
            </label>
          </Secao>
        </div>
        <Simulador config={config} produtos={produtos} />
      </div>
    </div>
  );
}
