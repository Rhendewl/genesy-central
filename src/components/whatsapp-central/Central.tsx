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
  // `curto`: o nome que cabe na grade do celular, onde todas as seções aparecem de uma vez.
  { id: "visao", rotulo: "Visão geral", curto: "Visão", icone: LayoutDashboard },
  { id: "conversas", rotulo: "Chat", curto: "Chat", icone: MessagesSquare },
  { id: "automacoes", rotulo: "Automações", curto: "Automações", icone: Bot },
  { id: "disparos", rotulo: "Disparos", curto: "Disparos", icone: Send },
  { id: "modelos", rotulo: "Modelos", curto: "Modelos", icone: MessageSquareText },
  { id: "ia", rotulo: "Atendimento IA", curto: "IA", icone: Sparkles },
  { id: "agenda", rotulo: "Agenda", curto: "Agenda", icone: CalendarDays },
  { id: "regras", rotulo: "Contatos e regras", curto: "Regras", icone: ShieldCheck },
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
        {/* No celular, uma grade com todas as seções à vista; do tablet para cima, a cápsula em linha. */}
        <nav aria-label="Seções da Central do WhatsApp" className="sm:-mx-1 sm:overflow-x-auto sm:px-1 sm:pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="lc-capsula grid grid-cols-4 gap-1 rounded-[22px] p-1 sm:inline-flex sm:rounded-full">
          {ABAS.map((a) => {
            const ativa = a.id === aba;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => abrir(a.id)}
                aria-current={ativa ? "page" : undefined}
                className={`relative flex min-h-[54px] flex-col items-center justify-center gap-1 rounded-[18px] px-1 text-[11px] font-semibold transition-colors duration-200 sm:inline-flex sm:h-10 sm:min-h-0 sm:shrink-0 sm:flex-row sm:gap-2 sm:rounded-full sm:px-4 sm:text-[13px] ${ativa ? "" : "hover:text-[var(--text-title)]"}`}
                style={{ color: ativa ? "var(--text-title)" : "var(--muted-foreground)" }}
              >
                {ativa && <motion.span layoutId="wa-aba-ativa" aria-hidden="true" className="lc-selecao absolute inset-0 rounded-[18px] sm:rounded-full" transition={semMovimento ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36, mass: 0.9 }} />}
                <a.icone size={16} className="relative" style={ativa ? { color: VERDE } : undefined} />
                <span className="relative leading-none sm:hidden">{a.curto}</span>
                <span className="relative hidden sm:inline">{a.rotulo}</span>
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
