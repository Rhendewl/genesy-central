"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface PropostaUi {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  resumo: string;
  estado: "pendente" | "enviando" | "feita" | "erro" | "cancelada";
  erro?: string;
  url?: string | null;
}

export interface AcaoUi { tool: string; resumo: string; url: string | null; ok: boolean; erro?: string }

export interface MensagemGideon {
  id: string;
  role: "user" | "assistant";
  content: string;
  propostas?: PropostaUi[];
  acoes?: AcaoUi[];
  erro?: boolean;
}

// A conversa vive só nesta sessão do navegador: fechou o app, ela some.
const CHAVE = "gideon:chat:sessao";
const MAX_GUARDADAS = 40;

function novoId() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function ler(): MensagemGideon[] {
  try {
    window.localStorage.removeItem("gideon:chat:v1"); // histórico antigo, que não guardamos mais
    const raw = window.sessionStorage.getItem(CHAVE);
    const lista = raw ? JSON.parse(raw) : [];
    return Array.isArray(lista) ? lista.slice(-MAX_GUARDADAS) : [];
  } catch {
    return [];
  }
}

function gravar(lista: MensagemGideon[]) {
  try { window.sessionStorage.setItem(CHAVE, JSON.stringify(lista.slice(-MAX_GUARDADAS))); } catch { /* armazenamento indisponível */ }
}

/** Conversa com o Gideon. Fica só enquanto a sessão do navegador estiver aberta. */
export function useGideonChat() {
  const [mensagens, setMensagens] = useState<MensagemGideon[]>([]);
  const [enviando, setEnviando] = useState(false);
  const carregado = useRef(false);

  useEffect(() => {
    setMensagens(ler());
    carregado.current = true;
  }, []);

  useEffect(() => {
    if (carregado.current) gravar(mensagens);
  }, [mensagens]);

  const enviar = useCallback(async (texto: string) => {
    const limpo = texto.trim();
    if (!limpo || enviando) return;
    const minha: MensagemGideon = { id: novoId(), role: "user", content: limpo };
    const historico = [...mensagens.filter(m => !m.erro), minha];
    setMensagens(prev => [...prev, minha]);
    setEnviando(true);
    try {
      const res = await fetch("/api/gideon/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mensagens: historico.map(m => ({ role: m.role, content: m.content })) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "O Gideon não conseguiu responder agora.");
      setMensagens(prev => [...prev, {
        id: novoId(),
        role: "assistant",
        content: json.texto ?? "",
        propostas: (json.propostas ?? []).map((p: Omit<PropostaUi, "estado">) => ({ ...p, estado: "pendente" as const })),
        acoes: json.acoes ?? [],
      }]);
    } catch (err) {
      setMensagens(prev => [...prev, { id: novoId(), role: "assistant", content: err instanceof Error ? err.message : "O Gideon não conseguiu responder agora.", erro: true }]);
    } finally {
      setEnviando(false);
    }
  }, [mensagens, enviando]);

  const mudarProposta = useCallback((msgId: string, propId: string, patch: Partial<PropostaUi>) => {
    setMensagens(prev => prev.map(m => m.id !== msgId ? m : { ...m, propostas: m.propostas?.map(p => p.id === propId ? { ...p, ...patch } : p) }));
  }, []);

  const confirmar = useCallback(async (msgId: string, proposta: PropostaUi) => {
    mudarProposta(msgId, proposta.id, { estado: "enviando", erro: undefined });
    try {
      const res = await fetch("/api/gideon/acoes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: proposta.tool, args: proposta.args }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Não foi possível lançar.");
      mudarProposta(msgId, proposta.id, { estado: "feita", url: json.url ?? null });
    } catch (err) {
      mudarProposta(msgId, proposta.id, { estado: "erro", erro: err instanceof Error ? err.message : "Não foi possível lançar." });
    }
  }, [mudarProposta]);

  const cancelar = useCallback((msgId: string, propId: string) => mudarProposta(msgId, propId, { estado: "cancelada" }), [mudarProposta]);

  const limpar = useCallback(() => setMensagens([]), []);

  return { mensagens, enviando, enviar, confirmar, cancelar, limpar };
}
