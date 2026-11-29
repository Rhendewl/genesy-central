"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUp, Check, Loader2, RefreshCw, Sparkles, X } from "lucide-react";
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

function negrito(linha: string, chave: string): ReactNode[] {
  return linha.split(/(\*\*[^*]+\*\*)/g).map((parte, i) =>
    parte.startsWith("**") && parte.endsWith("**")
      ? <strong key={`${chave}-${i}`} style={{ color: "var(--text-title)" }}>{parte.slice(2, -2)}</strong>
      : <Fragment key={`${chave}-${i}`}>{parte}</Fragment>);
}

/** Texto simples com listas ("- " e "1. ") e **negrito**. */
function TextoGideon({ texto }: { texto: string }) {
  const blocos: ReactNode[] = [];
  let lista: { tipo: "ul" | "ol"; itens: string[] } | null = null;
  const fechar = () => {
    if (!lista) return;
    const Tag = lista.tipo;
    blocos.push(
      <Tag key={`l${blocos.length}`} className={`${Tag === "ul" ? "list-disc" : "list-decimal"} flex flex-col gap-1 pl-5`}>
        {lista.itens.map((it, i) => <li key={i}>{negrito(it, `li${blocos.length}-${i}`)}</li>)}
      </Tag>,
    );
    lista = null;
  };
  texto.split("\n").forEach((bruta, i) => {
    const linha = bruta.trim();
    const ul = linha.match(/^[-•]\s+(.*)$/);
    const ol = linha.match(/^\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      const tipo = ul ? "ul" : "ol";
      if (lista && lista.tipo !== tipo) fechar();
      if (!lista) lista = { tipo, itens: [] };
      lista.itens.push((ul ?? ol)![1]);
      return;
    }
    fechar();
    if (linha) blocos.push(<p key={`p${i}`}>{negrito(linha, `p${i}`)}</p>);
  });
  fechar();
  return <div className="flex flex-col gap-2 text-sm leading-relaxed">{blocos}</div>;
}

function CartaoProposta({ proposta, onConfirmar, onCancelar }: { proposta: PropostaUi; onConfirmar: () => void; onCancelar: () => void }) {
  const financeiro = proposta.tool.startsWith("registrar_") || proposta.tool === "marcar_receita_paga";
  return (
    <div className="mt-2 rounded-2xl p-3" style={{ border: "1px solid var(--glass-border)", background: "var(--hover)" }}>
      <p className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--muted-foreground)" }}>{financeiro ? "Confirme o lançamento" : "Confirme"}</p>
      <p className="mt-1 text-sm font-medium" style={{ color: "var(--text-title)" }}>{proposta.resumo}</p>
      {proposta.estado === "feita" ? (
        <p className="mt-2 flex items-center gap-1.5 text-xs" style={{ color: "#34d399" }}>
          <Check size={14} /> Lançado{proposta.url ? <> · <Link href={proposta.url} className="underline">abrir</Link></> : null}
        </p>
      ) : proposta.estado === "cancelada" ? (
        <p className="mt-2 text-xs" style={{ color: "var(--muted-foreground)" }}>Cancelado. Nada foi lançado.</p>
      ) : (
        <>
          {proposta.estado === "erro" && <p className="mt-2 text-xs" style={{ color: "#f87171" }}>{proposta.erro}</p>}
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={onConfirmar} disabled={proposta.estado === "enviando"} className="flex min-h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold disabled:opacity-60" style={{ background: "var(--text-title)", color: "var(--background)" }}>
              {proposta.estado === "enviando" && <Loader2 size={12} className="animate-spin" />} Confirmar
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
            <p className="text-sm" style={{ color: "var(--text-title)" }}>Pergunte sobre o CRM, o tráfego ou o caixa, ou peça para eu criar uma tarefa, uma nota ou um lançamento.</p>
            <div className="flex flex-wrap gap-2">
              {ATALHOS.map(a => (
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
                    <div className="min-w-0 max-w-[92%] rounded-2xl rounded-tl-md px-3 py-2.5" style={{ background: "var(--hover)", border: "1px solid var(--glass-border)", color: m.erro ? "#f87171" : "var(--text-body, var(--text-title))" }}>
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
        <textarea
          id="gideon-campo"
          ref={campoRef}
          rows={1}
          value={texto}
          onChange={e => setTexto(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); enviar(); } }}
          placeholder="Pergunte ou peça algo"
          className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl px-3 py-2.5 text-sm outline-none"
          style={{ background: "var(--hover)", border: "1px solid var(--glass-border)", color: "var(--text-title)" }}
        />
        <button type="submit" disabled={!texto.trim() || enviando} aria-label="Enviar" className="flex h-11 w-11 flex-none items-center justify-center rounded-full disabled:opacity-40" style={{ background: "var(--text-title)", color: "var(--background)" }}>
          <ArrowUp size={18} />
        </button>
      </form>
    </div>
  );
}
