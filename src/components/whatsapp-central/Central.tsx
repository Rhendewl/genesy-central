"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Bot, CalendarDays, LayoutDashboard, Sparkles, MessageSquareText, MessagesSquare, Send, ShieldCheck } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Agenda } from "./Agenda";
import { Automacoes } from "./Automacoes";
import { ContatosRegras } from "./ContatosRegras";
import { Conversas } from "./Conversas";
import { Disparos } from "./Disparos";
import { Ia } from "./Ia";
import { Modelos } from "./Modelos";
import { VisaoGeral } from "./VisaoGeral";
import { Etiqueta, VERDE } from "./pecas";

// "conversas" segue como id (links dos avisos usam ?aba=conversas); na tela o nome é Chat.
const ABAS = [
  { id: "visao", rotulo: "Visão geral", icone: LayoutDashboard },
  { id: "conversas", rotulo: "Chat", icone: MessagesSquare },
  { id: "automacoes", rotulo: "Automações", icone: Bot },
  { id: "disparos", rotulo: "Disparos", icone: Send },
  { id: "modelos", rotulo: "Modelos", icone: MessageSquareText },
  { id: "ia", rotulo: "Atendimento IA", icone: Sparkles },
  { id: "agenda", rotulo: "Agenda", icone: CalendarDays },
  { id: "regras", rotulo: "Contatos e regras", icone: ShieldCheck },
] as const;
export type AbaId = (typeof ABAS)[number]["id"];

export function CentralWhatsapp() {
  const [aba, setAba] = useState<AbaId>("visao");
  const semMovimento = useReducedMotion();
  const [simulacao, setSimulacao] = useState<boolean | null>(null);

  useEffect(() => {
    const inicial = new URLSearchParams(window.location.search).get("aba");
    if (ABAS.some((a) => a.id === inicial)) setAba(inicial as AbaId);
  }, []);

  function abrir(id: AbaId) {
    setAba(id);
    const url = new URL(window.location.href);
    url.searchParams.set("aba", id);
    if (id !== "conversas") url.searchParams.delete("contato");
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="dashboard-geral-bg wa-tema">
      <div className="relative isolate mx-auto mb-24 max-w-6xl space-y-5 px-4 pb-10 sm:px-6">
        <div aria-hidden className="modulo-vidro" />
        <div className="-mx-4 sm:-mx-6">
          <Header
            title="Central do WhatsApp"
            subtitle="Disparos, automações, modelos e conversas num só lugar"
            actions={simulacao ? <Etiqueta tom="ambar">Modo simulação · nada é enviado de verdade</Etiqueta> : undefined}
          />
        </div>
        <nav aria-label="Seções da Central do WhatsApp" className="-mx-1 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="lc-capsula inline-flex gap-1 rounded-full p-1">
          {ABAS.map((a) => {
            const ativa = a.id === aba;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => abrir(a.id)}
                aria-current={ativa ? "page" : undefined}
                className={`relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors duration-200 ${ativa ? "" : "hover:text-[var(--text-title)]"}`}
                style={{ color: ativa ? "var(--text-title)" : "var(--muted-foreground)" }}
              >
                {ativa && <motion.span layoutId="wa-aba-ativa" aria-hidden="true" className="lc-selecao absolute inset-0 rounded-full" transition={semMovimento ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36, mass: 0.9 }} />}
                <a.icone size={15} className="relative" style={ativa ? { color: VERDE } : undefined} />
                <span className="relative">{a.rotulo}</span>
              </button>
            );
          })}
        </div>
        </nav>
        {aba === "visao" && <VisaoGeral abrir={abrir} onModo={(modo) => setSimulacao(modo === "simulacao")} />}
        {aba === "disparos" && <Disparos />}
        {aba === "automacoes" && <Automacoes />}
        {aba === "modelos" && <Modelos />}
        {aba === "conversas" && <Conversas />}
        {aba === "ia" && <Ia />}
        {aba === "agenda" && <Agenda />}
        {aba === "regras" && <ContatosRegras onModo={(modo) => setSimulacao(modo === "simulacao")} />}
      </div>
    </div>
  );
}
