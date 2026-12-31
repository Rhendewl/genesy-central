"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowUp, Check, ListChecks, Loader2, RefreshCw, Sparkles, TrendingUp, X, type LucideIcon } from "lucide-react";
import type { ContextoLeitura } from "@/store/gideon-contexto";
import type { GideonHoje } from "@/hooks/useGideonSinais";
import type { MensagemGideon, PropostaUi } from "@/hooks/useGideonChat";
import { GideonOrb } from "./GideonOrb";

// ─────────────────────────────────────────────────────────────────────────────
// Chat do Gideon: cartão "Hoje", atalhos, conversa e cartões de confirmação.
// ─────────────────────────────────────────────────────────────────────────────

const ATALHOS = [
  "O que precisa da minha atenção hoje?",
  "Como está o CRM nos últimos 30 dias?",
  "Como está o tráfego este mês?",
  "Como está o caixa do mês?",
  "De onde vêm os leads que mais vendem?",
  "Lançar uma saída",
];

const ATALHOS_OBRA = [
  "O que eu gravo primeiro esta semana?",
  "Por que meu alcance mudou?",
  "Qual post vale repetir, e como?",
  "Meu conteúdo está trazendo contato?",
];

function negrito(linha: string, chave: string, destaque = "var(--text-title)"): ReactNode[] {
  return linha.split(/(\*\*[^*]+\*\*)/g).map((parte, i) =>
    parte.startsWith("**") && parte.endsWith("**")
      ? <strong key={`${chave}-${i}`} className="font-semibold" style={{ color: destaque }}>{parte.slice(2, -2)}</strong>
      : <Fragment key={`${chave}-${i}`}>{parte}</Fragment>);
}

type Tom = "atencao" | "acao" | "bom" | "neutro";

const TOM: Record<Tom, { cor: string; fundo: string; borda: string; Icone: LucideIcon | null }> = {
  atencao: { cor: "#fbbf24", fundo: "rgba(251,191,36,0.08)", borda: "rgba(251,191,36,0.28)", Icone: AlertTriangle },
  acao: { cor: "#34d399", fundo: "rgba(52,211,153,0.08)", borda: "rgba(52,211,153,0.28)", Icone: ListChecks },
  bom: { cor: "#25bbff", fundo: "rgba(37,187,255,0.08)", borda: "rgba(37,187,255,0.28)", Icone: TrendingUp },
  neutro: { cor: "var(--text-title)", fundo: "rgba(255,255,255,0.03)", borda: "var(--glass-border)", Icone: null },
};

function tomDoTitulo(t: string): Tom {
  if (/aten[cç]|risco|alerta|cuidado|problema|preocup/i.test(t)) return "atencao";
  if (/fazer|a[cç][aãoõ]|pr[oó]xim|recomend|sugest|passo/i.test(t)) return "acao";
  if (/oportun|positiv|funcion|destaque|bom|melhor/i.test(t)) return "bom";
  return "neutro";
}

/** Título de seção: linha só em negrito ("**Merece atenção**") ou curta terminando em ":". */
function tituloDaLinha(linha: string): string | null {
  const m = linha.match(/^\*\*([^*]{2,60})\*\*:?$/) ?? linha.match(/^#{1,4}\s+(.{2,60})$/) ?? linha.match(/^([^-•*\d][^.!?]{1,40}):$/);
  return m ? m[1].replace(/:$/, "").trim() : null;
}

interface Secao { titulo: string | null; linhas: string[] }

/** Resposta do Gideon em blocos: resumo em destaque, depois cada seção (atenção, o que fazer…) num cartão. */
function TextoGideon({ texto }: { texto: string }) {
  const secoes: Secao[] = [{ titulo: null, linhas: [] }];
  for (const bruta of texto.split("\n")) {
    const linha = bruta.trim();
    const titulo = tituloDaLinha(linha);
    if (titulo) secoes.push({ titulo, linhas: [] });
    else if (linha) secoes[secoes.length - 1].linhas.push(linha);
  }
  const [abertura, ...resto] = secoes;
  const temSecoes = resto.length > 0;

  return (
    <div className="flex flex-col gap-2.5 text-sm leading-relaxed" style={{ color: "var(--text-title)" }}>
      {abertura.linhas.length > 0 && (
        <Itens linhas={abertura.linhas} chave="a" tom="neutro" resumo={temSecoes} />
      )}
      {resto.map((sec, i) => {
        const tom = tomDoTitulo(sec.titulo ?? "");
        const t = TOM[tom];
        return (
          <div key={i} className="rounded-xl px-3 py-2.5" style={{ background: t.fundo, border: `1px solid ${t.borda}` }}>
            <p className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide" style={{ color: t.cor }}>
              {t.Icone && <t.Icone size={13} />} {sec.titulo}
            </p>
            <Itens linhas={sec.linhas} chave={`s${i}`} tom={tom} />
          </div>
        );
      })}
    </div>
  );
}

function Itens({ linhas, chave, tom, resumo = false }: { linhas: string[]; chave: string; tom: Tom; resumo?: boolean }) {
  const destaque = tom === "neutro" ? "#8fd8ff" : TOM[tom].cor;
  const blocos: ReactNode[] = [];
  let lista: string[] = [];
  let numerada = false;
  const fechar = () => {
    if (!lista.length) return;
    blocos.push(
      <ul key={`${chave}l${blocos.length}`} className="flex flex-col gap-1.5">
        {lista.map((it, i) => (
          <li key={i} className="flex gap-2">
            {tom === "acao" || numerada ? (
              <span className="mt-0.5 flex h-[18px] w-[18px] flex-none items-center justify-center rounded-full text-[10px] font-bold" style={{ background: tom === "acao" ? "rgba(52,211,153,0.18)" : "rgba(255,255,255,0.08)", color: tom === "acao" ? "#34d399" : "var(--text-title)" }}>{i + 1}</span>
            ) : (
              <span className="mt-[7px] h-1.5 w-1.5 flex-none rounded-full" style={{ background: tom === "neutro" ? "rgba(255,255,255,0.5)" : TOM[tom].cor }} />
            )}
            <span className="min-w-0">{negrito(it, `${chave}-${i}`, destaque)}</span>
          </li>
        ))}
      </ul>,
    );
    lista = [];
    numerada = false;
  };
  linhas.forEach((linha, i) => {
    const ul = linha.match(/^[-•*]\s+(.*)$/);
    const ol = linha.match(/^\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      if (ol) numerada = true;
      lista.push((ul ?? ol)![1]);
      return;
    }
    fechar();
    const primeira = resumo && blocos.length === 0;
    blocos.push(<p key={`${chave}p${i}`} className={primeira ? "text-[15px] font-medium leading-snug" : ""}>{negrito(linha, `${chave}p${i}`, destaque)}</p>);
  });
  fechar();
  return <div className="flex flex-col gap-2">{blocos}</div>;
}

function CartaoProposta({ proposta, onConfirmar, onCancelar }: { proposta: PropostaUi; onConfirmar: () => void; onCancelar: () => void }) {
  const financeiro = proposta.tool.startsWith("registrar_") || proposta.tool === "marcar_receita_paga";
  const obra = proposta.tool.startsWith("obra_");
  const agente = proposta.tool === "pedir_agente" ? (proposta.args.agente === "bruce" ? "Bruce" : "Alfred") : null;
  return (
    <div className="mt-2 rounded-2xl p-3" style={{ border: "1px solid var(--glass-border)", background: "var(--hover)" }}>
      <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--muted-foreground)" }}>{agente ? `Enviar ao ${agente}` : financeiro ? "Confirme o lançamento" : obra ? "Obra Digital" : "Confirme"}</p>
      <p className="mt-1 text-sm font-medium" style={{ color: "var(--text-title)" }}>{proposta.resumo}</p>
      {proposta.estado === "feita" ? (
        <p className="mt-2 flex items-center gap-1.5 text-xs" style={{ color: "#34d399" }}>
          <Check size={14} /> {agente ? `Enviado ao ${agente}. A resposta aparece no módulo Agentes` : obra ? "Feito" : "Lançado"}{proposta.url ? <> · <Link href={proposta.url} className="underline">abrir</Link></> : null}
        </p>
      ) : proposta.estado === "cancelada" ? (
        <p className="mt-2 text-xs" style={{ color: "var(--muted-foreground)" }}>{agente ? "Cancelado. Nada foi enviado." : obra ? "Cancelado. Nada mudou." : "Cancelado. Nada foi lançado."}</p>
      ) : (
        <>
          {proposta.estado === "erro" && <p className="mt-2 text-xs" style={{ color: "#f87171" }}>{proposta.erro}</p>}
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={onConfirmar} disabled={proposta.estado === "enviando"} className="flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold disabled:opacity-60" style={{ background: "var(--text-title)", color: "var(--background)" }}>
              {proposta.estado === "enviando" && <Loader2 size={12} className="animate-spin" />} {agente ? "Enviar" : "Confirmar"}
            </button>
            <button type="button" onClick={onCancelar} disabled={proposta.estado === "enviando"} className="min-h-9 rounded-xl px-3 text-xs" style={{ color: "var(--muted-foreground)", border: "1px solid var(--glass-border)" }}>
              Cancelar
            </button>
          </div>
        </>
      )}
    </div>
  );
}

interface Props {
  mensagens: MensagemGideon[];
  enviando: boolean;
  hoje: GideonHoje | null;
  onEnviar: (texto: string) => void;
  onConfirmar: (msgId: string, p: PropostaUi) => void;
  onCancelar: (msgId: string, propId: string) => void;
  onVerNotificacoes: () => void;
  /** tela aberta com dados que o Gideon sabe ler */
  contexto?: ContextoLeitura | null;
  onLerDados?: (c: ContextoLeitura, atualizar?: boolean) => void;
}

function BotaoLerDados({ contexto, enviando, onLerDados, compacto = false }: { contexto: ContextoLeitura; enviando: boolean; onLerDados: (c: ContextoLeitura) => void; compacto?: boolean }) {
  return (
    <button
      type="button"
      disabled={enviando}
      onClick={() => onLerDados(contexto)}
      className={`flex min-w-0 items-center gap-1.5 rounded-full font-medium transition-colors disabled:opacity-50 ${compacto ? "px-3 py-1.5 text-xs" : "px-3.5 py-2 text-sm"}`}
      style={{ background: "rgba(37,187,255,0.14)", border: "1px solid rgba(37,187,255,0.45)", color: "var(--text-title)" }}
    >
      <Sparkles size={compacto ? 13 : 15} style={{ color: "#25bbff" }} className="flex-none" />
      <span className="truncate">Ler dados · {contexto.nome}</span>
    </button>
  );
}

export function GideonChat({ mensagens, enviando, hoje, onEnviar, onConfirmar, onCancelar, onVerNotificacoes, contexto, onLerDados }: Props) {
  const [texto, setTexto] = useState("");
  const fimRef = useRef<HTMLDivElement>(null);
  const campoRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (mensagens.length > 0 || enviando) fimRef.current?.scrollIntoView({ block: "end" });
  }, [mensagens.length, enviando]);

  function enviar(valor = texto) {
    if (!valor.trim() || enviando) return;
    onEnviar(valor);
    setTexto("");
    campoRef.current?.focus();
  }

  const pedeVoce = (hoje?.urgentes ?? 0) + (hoje?.tarefasVencidas ?? 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-3">
        {hoje && (
          <button type="button" onClick={onVerNotificacoes} className="mb-3 grid w-full grid-cols-2 gap-2 rounded-2xl p-3 text-left" style={{ border: "1px solid var(--glass-border)", background: "var(--hover)" }}>
            <span className="col-span-2 text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--muted-foreground)" }}>Hoje</span>
            <span>
              <span className="block text-lg font-semibold" style={{ color: pedeVoce ? "#fca5a5" : "var(--text-title)" }}>{pedeVoce}</span>
              <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>{pedeVoce === 1 ? "ponto pede você" : "pontos pedem você"}</span>
            </span>
            <span>
              <span className="block text-lg font-semibold" style={{ color: "var(--text-title)" }}>{hoje.tarefasCriadas + hoje.tarefasFechadas}</span>
              <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>{`tarefas: ${hoje.tarefasCriadas} criadas, ${hoje.tarefasFechadas} fechadas`}</span>
            </span>
          </button>
        )}

        {mensagens.length === 0 ? (
          <div className="flex flex-col gap-3 pt-1">
            <div className="flex justify-center">
              <GideonOrb variante="destaque" size={240} pensando={enviando} />
            </div>
            {contexto && onLerDados && (
              <div className="flex flex-col items-start gap-2 rounded-2xl p-3" style={{ border: "1px solid var(--glass-border)", background: "var(--hover)" }}>
                <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>
                  Você está em <span style={{ color: "var(--text-title)" }}>{contexto.nome}</span>, últimos {contexto.dias} dias.
                </p>
                <BotaoLerDados contexto={contexto} enviando={enviando} onLerDados={onLerDados} />
              </div>
            )}
            <p className="text-sm" style={{ color: "var(--text-title)" }}>{contexto?.tela === "obra" ? "Pergunte sobre o seu conteúdo" : "Pergunte sobre o CRM, o tráfego, o conteúdo ou o caixa"}, ou peça para eu criar uma tarefa, uma nota ou um lançamento.</p>
            <div className="flex flex-wrap gap-2">
              {(contexto?.tela === "obra" ? ATALHOS_OBRA : ATALHOS).map(a => (
                <button key={a} type="button" onClick={() => enviar(a)} className="rounded-full px-3 py-1.5 text-xs transition-colors hover:bg-[var(--hover)]" style={{ border: "1px solid var(--glass-border)", color: "var(--text-title)" }}>
                  {a}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="flex flex-col gap-3" aria-live="polite">
            {mensagens.map(m => (
              <li key={m.id} className={m.role === "user" ? "flex justify-end" : "flex flex-col items-start gap-1"}>
                {m.role === "user" ? (
                  <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md px-3 py-2 text-sm" style={{ background: "var(--text-title)", color: "var(--background)" }}>{m.content}</p>
                ) : (
                  <>
                    <span className="px-1 text-[11px] font-medium" style={{ color: "var(--muted-foreground)" }}>Gideon</span>
                    <div className="min-w-0 max-w-[92%] rounded-2xl rounded-tl-md px-3 py-2.5" style={{ background: "var(--hover)", border: "1px solid var(--glass-border)", color: m.erro ? "#f87171" : "var(--text-title)" }}>
                      <TextoGideon texto={m.content} />
                      {m.acoes?.map((a, i) => (
                        <p key={i} className="mt-2 flex items-center gap-1.5 text-xs" style={{ color: a.ok ? "#34d399" : "#f87171" }}>
                          {a.ok ? <Check size={13} /> : <X size={13} />} {a.ok ? a.resumo : `${a.resumo}: ${a.erro}`}
                          {a.ok && a.url && <Link href={a.url} className="underline" style={{ color: "var(--text-title)" }}>abrir</Link>}
                        </p>
                      ))}
                      {m.propostas?.map(p => (
                        <CartaoProposta key={p.id} proposta={p} onConfirmar={() => onConfirmar(m.id, p)} onCancelar={() => onCancelar(m.id, p.id)} />
                      ))}
                    </div>
                    {m.leitura && !m.erro && onLerDados && (
                      <button type="button" disabled={enviando} onClick={() => onLerDados(m.leitura!, true)} className="flex items-center gap-1 px-1 text-[11px] disabled:opacity-50" style={{ color: "var(--muted-foreground)" }}>
                        <RefreshCw size={11} /> {m.guardada ? "Leitura guardada de hoje · atualizar" : "Atualizar leitura"}
                      </button>
                    )}
                  </>
                )}
              </li>
            ))}
            {enviando && (
              <li className="flex flex-col items-start gap-1">
                <span className="px-1 text-[11px] font-medium" style={{ color: "var(--muted-foreground)" }}>Gideon</span>
                <span className="flex items-center gap-2 rounded-2xl rounded-tl-md px-3 py-2.5 text-xs" style={{ background: "var(--hover)", border: "1px solid var(--glass-border)", color: "var(--muted-foreground)" }}>
                  <Loader2 size={14} className="animate-spin" /> Olhando os dados…
                </span>
              </li>
            )}
          </ul>
        )}
        <div ref={fimRef} />
      </div>

      {contexto && onLerDados && mensagens.length > 0 && (
        <div className="px-4 pt-2" style={{ borderTop: "1px solid var(--glass-border)" }}>
          <BotaoLerDados contexto={contexto} enviando={enviando} onLerDados={onLerDados} compacto />
        </div>
      )}
      <form
        onSubmit={e => { e.preventDefault(); enviar(); }}
        className="flex items-end gap-2 px-4 pb-4 pt-2"
        style={{ borderTop: contexto && onLerDados && mensagens.length > 0 ? "none" : "1px solid var(--glass-border)" }}
      >
        <label htmlFor="gideon-campo" className="sr-only">Mensagem para o Gideon</label>
        <div className="gideon-campo flex min-w-0 flex-1 rounded-2xl">
        <span className="gideon-borda" aria-hidden="true" />
        <textarea
          id="gideon-campo"
          ref={campoRef}
          rows={1}
          value={texto}
          onChange={e => setTexto(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
          placeholder="Pergunte ou peça algo"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl bg-transparent px-3 py-2.5 text-sm outline-none"
          style={{ background: "rgba(255,255,255,0.04)", color: "var(--text-title)" }}
        />
        </div>
        <button type="submit" disabled={!texto.trim() || enviando} aria-label="Enviar" className="flex h-11 w-11 flex-none items-center justify-center rounded-full disabled:opacity-40" style={{ background: "var(--text-title)", color: "var(--background)" }}>
          <ArrowUp size={18} />
        </button>
      </form>
    </div>
  );
}
