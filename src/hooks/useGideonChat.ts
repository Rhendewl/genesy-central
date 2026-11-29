"use client";

import { useCallback, useEffect, useState } from "react";
import type { ContextoLeitura } from "@/store/gideon-contexto";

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
  /** resposta a um "Ler dados": permite atualizar a leitura */
  leitura?: ContextoLeitura;
  /** a leitura veio guardada de hoje */
  guardada?: boolean;
}

// A conversa vive só nesta sessão do navegador: fechou o app, ela some.
const CHAVE = "gideon:chat:sessao";
const MAX_GUARDADAS = 40;

const ESPERA_MAX_MS = 4 * 60_000;
const espera = (ms: number) => new Promise(r => setTimeout(r, ms));

/** No modo agente, a resposta vem da sessão "gideon" no servidor: acompanha até chegar. */
async function aguardarPedido(id: string): Promise<{ texto?: string; propostas?: unknown[]; acoes?: unknown[]; guardada?: boolean }> {
  const inicio = Date.now();
  let intervalo = 1500;
  while (Date.now() - inicio < ESPERA_MAX_MS) {
    await espera(intervalo);
    intervalo = Math.min(4000, intervalo + 250);
    const res = await fetch(`/api/gideon/pedidos/${id}`, { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error ?? "O Gideon não conseguiu responder agora.");
    if (json.status === "respondido") return json;
    if (json.status === "erro") throw new Error(json.erro ?? "O Gideon não conseguiu responder agora.");
  }
  throw new Error("O Gideon está demorando para responder. A sessão dele no servidor pode estar parada.");
}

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
  const [pronto, setPronto] = useState(false);

  // Carrega a conversa da sessão antes de começar a gravar (senão a lista vazia inicial apagaria a salva).
  useEffect(() => {
    setMensagens(ler());
    setPronto(true);
  }, []);

  useEffect(() => {
    if (pronto) gravar(mensagens);
  }, [mensagens, pronto]);

  const pedir = useCallback(async (minha: MensagemGideon, corpo: Record<string, unknown>, leitura?: ContextoLeitura) => {
    setMensagens(prev => [...prev, minha]);
    setEnviando(true);
    try {
      const res = await fetch("/api/gideon/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
      });
      let json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "O Gideon não conseguiu responder agora.");
      const guardada = Boolean(json.guardada);
      if (json.pedido_id) json = await aguardarPedido(json.pedido_id);
      setMensagens(prev => [...prev, {
        id: novoId(),
        role: "assistant",
        content: json.texto ?? "",
        propostas: (json.propostas ?? []).map((p: Omit<PropostaUi, "estado">) => ({ ...p, estado: "pendente" as const })),
        acoes: (json.acoes ?? []) as AcaoUi[],
        leitura,
        guardada,
      }]);
    } catch (err) {
      setMensagens(prev => [...prev, { id: novoId(), role: "assistant", content: err instanceof Error ? err.message : "O Gideon não conseguiu responder agora.", erro: true }]);
    } finally {
      setEnviando(false);
    }
  }, []);

  const enviar = useCallback(async (texto: string) => {
    const limpo = texto.trim();
    if (!limpo || enviando) return;
    const minha: MensagemGideon = { id: novoId(), role: "user", content: limpo };
    const historico = [...mensagens.filter(m => !m.erro && !m.leitura), minha];
    await pedir(minha, { mensagens: historico.map(m => ({ role: m.role, content: m.content })) });
  }, [mensagens, enviando, pedir]);

  /** "Ler dados" da tela aberta. atualizar = ignora a leitura guardada de hoje. */
  const lerDados = useCallback(async (contexto: ContextoLeitura, atualizar = false) => {
    if (enviando) return;
    const minha: MensagemGideon = { id: novoId(), role: "user", content: `${atualizar ? "Atualizar leitura" : "Ler dados"} · ${contexto.nome}` };
    await pedir(minha, { mensagens: [], leitura: contexto, atualizar }, contexto);
  }, [enviando, pedir]);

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

  return { mensagens, enviando, enviar, lerDados, confirmar, cancelar, limpar };
}
