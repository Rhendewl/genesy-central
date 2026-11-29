"use client";

// ─────────────────────────────────────────────────────────────────────────────
// Conversa com o Alfred e o Bruce pela plataforma. A mensagem chega na sessão do
// agente em poucos segundos; a resposta dele aparece aqui (e vira notificação).
// Pedidos que o Gideon faz (depois da sua confirmação) também aparecem aqui.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Check, CheckCheck, Clock, Loader2, MessagesSquare, Sparkles } from "lucide-react";
import { AGENTES_INFO, tempoRelativo } from "@/lib/esteira/board";
import type { EsteiraAgente } from "@/types/esteira";
import "@/components/gideon/gideon.css";

interface Mensagem {
  id: string;
  agente: EsteiraAgente;
  direcao: "para_agente" | "do_agente";
  origem: "plataforma" | "gideon" | "agente";
  autor_nome: string | null;
  texto: string;
  status: "pendente" | "entregue" | "respondida" | "registrada";
  created_at: string;
}

const AGENTES: EsteiraAgente[] = ["alfred", "bruce"];

export function ConversaAgentes({ agenteInicial }: { agenteInicial?: EsteiraAgente | null }) {
  const [agente, setAgente] = useState<EsteiraAgente>(agenteInicial ?? "alfred");
  const [mensagens, setMensagens] = useState<Mensagem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const fim = useRef<HTMLDivElement>(null);
  const [agora, setAgora] = useState(Date.now());

  useEffect(() => { if (agenteInicial) setAgente(agenteInicial); }, [agenteInicial]);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch(`/api/agentes/mensagens?agente=${agente}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Não foi possível carregar a conversa.");
      setMensagens(json.mensagens ?? []);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar a conversa.");
    } finally {
      setCarregando(false);
      setAgora(Date.now());
    }
  }, [agente]);

  // Atualiza sozinho a cada 4 s enquanto a aba está visível.
  useEffect(() => {
    setCarregando(true);
    void carregar();
    const t = window.setInterval(() => { if (!document.hidden) void carregar(); }, 4000);
    return () => window.clearInterval(t);
  }, [carregar]);

  useEffect(() => { fim.current?.scrollIntoView({ block: "end" }); }, [mensagens.length]);

  async function enviar() {
    const limpo = texto.trim();
    if (!limpo || enviando) return;
    setEnviando(true);
    try {
      const res = await fetch("/api/agentes/mensagens", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agente, texto: limpo }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Não foi possível enviar.");
      setTexto("");
      await carregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível enviar.");
    } finally {
      setEnviando(false);
    }
  }

  const info = AGENTES_INFO[agente];
  const nomeCurto = info.nome.split(" ")[0];

  return (
    <section aria-label="Conversa com os agentes" className="lc-card overflow-hidden !p-0">
      <div className="flex flex-wrap items-center gap-3 px-5 pb-3 pt-4" style={{ borderBottom: "1px solid var(--glass-border)" }}>
        <MessagesSquare size={16} style={{ color: info.cor }} />
        <p className="text-sm font-semibold" style={{ color: "var(--text-title)" }}>Conversa</p>
        <p className="text-xs" style={{ color: "var(--text-subtitle)" }}>A mensagem chega na sessão dele em segundos. Sem histórico: a conversa some depois de 24 h.</p>
        <div className="ml-auto flex gap-1 rounded-xl p-1" style={{ background: "var(--glass-bg-soft)", border: "1px solid var(--glass-border)" }}>
          {AGENTES.map(a => (
            <button
              key={a}
              type="button"
              onClick={() => setAgente(a)}
              className="rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
              style={agente === a ? { background: "var(--segment-active-bg)", boxShadow: "var(--segment-active-shadow)", color: "var(--text-title)" } : { color: "var(--text-subtitle)" }}
            >
              {AGENTES_INFO[a].nome.split(" ")[0]}
            </button>
          ))}
        </div>
      </div>

      <div className="max-h-[420px] min-h-[180px] overflow-y-auto px-5 py-4">
        {carregando && mensagens.length === 0 ? (
          <div className="flex items-center gap-2 text-xs" style={{ color: "var(--text-subtitle)" }}><Loader2 size={14} className="animate-spin" /> Carregando…</div>
        ) : mensagens.length === 0 ? (
          <p className="text-sm" style={{ color: "var(--text-subtitle)" }}>
            Nenhuma mensagem com o {nomeCurto} ainda. Peça algo aqui, ou aceite um pedido que o Gideon sugerir.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {mensagens.map(m => {
              const minha = m.direcao === "para_agente";
              return (
                <li key={m.id} className={minha ? "flex flex-col items-end gap-1" : "flex flex-col items-start gap-1"}>
                  <span className="flex items-center gap-1 px-1 text-[11px]" style={{ color: "var(--text-subtitle)" }}>
                    {minha ? (
                      <>{m.origem === "gideon" && <Sparkles size={11} style={{ color: "#25bbff" }} />}{m.autor_nome ?? "Você"}{m.origem === "gideon" ? " pelo Gideon" : ""}</>
                    ) : (
                      <span style={{ color: info.cor }}>{nomeCurto}</span>
                    )}
                    <span>· {tempoRelativo(m.created_at, agora)}</span>
                  </span>
                  <p
                    className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${minha ? "rounded-br-md" : "rounded-tl-md"}`}
                    style={minha
                      ? { background: "var(--text-title)", color: "var(--background)" }
                      : { background: `${info.cor}14`, border: `1px solid ${info.cor}40`, color: "var(--text-title)" }}
                  >
                    {m.texto}
                  </p>
                  {minha && (
                    <span className="flex items-center gap-1 px-1 text-[10px]" style={{ color: "var(--text-subtitle)" }}>
                      {m.status === "pendente" ? <><Clock size={10} /> aguardando a sessão do {nomeCurto}</>
                        : m.status === "entregue" ? <><Check size={10} /> entregue ao {nomeCurto}</>
                        : <><CheckCheck size={10} style={{ color: "#34d399" }} /> respondida</>}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div ref={fim} />
      </div>

      {erro && <p className="px-5 pb-2 text-xs" style={{ color: "#f87171" }}>{erro}</p>}

      <form onSubmit={e => { e.preventDefault(); void enviar(); }} className="flex items-end gap-2 px-5 pb-4 pt-2" style={{ borderTop: "1px solid var(--glass-border)" }}>
        <div className="gideon-campo flex min-w-0 flex-1 rounded-2xl">
          <span className="gideon-borda" aria-hidden="true" />
          <label htmlFor="conversa-agente" className="sr-only">Mensagem para o {nomeCurto}</label>
          <textarea
            id="conversa-agente"
            rows={1}
            value={texto}
            onChange={e => setTexto(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void enviar(); } }}
            placeholder={`Escreva para o ${nomeCurto}`}
            className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl bg-transparent px-3 py-2.5 text-sm outline-none"
            style={{ background: "rgba(255,255,255,0.04)", color: "var(--text-title)" }}
          />
        </div>
        <button type="submit" disabled={!texto.trim() || enviando} aria-label="Enviar" className="flex h-11 w-11 flex-none items-center justify-center rounded-full disabled:opacity-40" style={{ background: "var(--text-title)", color: "var(--background)" }}>
          {enviando ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={18} />}
        </button>
      </form>
    </section>
  );
}
