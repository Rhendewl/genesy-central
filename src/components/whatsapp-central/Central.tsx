"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Bot, CalendarDays, LayoutDashboard, Sparkles, MessageSquareText, MessagesSquare, Send, ShieldCheck, UsersRound, Repeat } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { Agenda } from "./Agenda";
import { Automacoes } from "./Automacoes";
import { ContatosRegras } from "./ContatosRegras";
import { Conversas } from "./Conversas";
import { Disparos } from "./Disparos";
import { Grupo } from "./Grupo";
import { Rotinas } from "./Rotinas";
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
  { id: "grupo", rotulo: "Grupo", curto: "Grupo", icone: UsersRound },
  { id: "rotinas", rotulo: "Rotinas", curto: "Rotinas", icone: Repeat },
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

  // No celular a faixa rola para o lado: a seção aberta vem para o meio, sem mexer na rolagem da página.
  const faixa = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = faixa.current;
    const botao = nav?.querySelector<HTMLElement>("[data-ativa]");
    if (!nav || !botao) return;
    const alvo = botao.offsetLeft - (nav.clientWidth - botao.offsetWidth) / 2;
    nav.scrollTo({ left: Math.max(0, alvo), behavior: "smooth" });
  }, [aba]);

  function abrir(id: AbaId) {
    setAba(id);
    const url = new URL(window.location.href);
    url.searchParams.set("aba", id);
    if (id !== "conversas") url.searchParams.delete("contato");
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="dashboard-geral-bg wa-tema">
      <div className="mx-auto max-w-6xl space-y-5 px-4 pb-10 sm:px-6">
        <div className="-mx-4 sm:-mx-6">
          <Header
            title="Central do WhatsApp"
            subtitle="Disparos, automações, grupo, modelos e conversas num só lugar"
            actions={simulacao ? <Etiqueta tom="ambar">Modo simulação · nada é enviado de verdade</Etiqueta> : undefined}
          />
        </div>
        {/* Uma linha só. No celular ela rola para o lado, vai até a borda da tela e usa os nomes curtos. */}
        <nav ref={faixa} aria-label="Seções da Central do WhatsApp" className="relative -mx-4 overflow-x-auto px-4 pb-1 sm:-mx-1 sm:px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {/* w-max: a cápsula tem a largura das abas (sem isso ela parava na largura da tela e as últimas abas ficavam de fora). */}
          <div className="lc-capsula wa-abas flex w-max gap-0.5 rounded-full p-1">
          {ABAS.map((a) => {
            const ativa = a.id === aba;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => abrir(a.id)}
                aria-current={ativa ? "page" : undefined}
                data-ativa={ativa || undefined}
                className={`relative inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold transition-colors duration-200 lg:px-2.5 ${ativa ? "" : "hover:text-[var(--text-title)]"}`}
                style={{ color: ativa ? "var(--text-title)" : "var(--muted-foreground)" }}
              >
                {ativa && <motion.span layoutId="wa-aba-ativa" aria-hidden="true" className="lc-selecao absolute inset-0 rounded-full" transition={semMovimento ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36, mass: 0.9 }} />}
                <a.icone size={16} className="relative" style={ativa ? { color: VERDE } : undefined} />
                <span className="relative lg:hidden">{a.curto}</span>
                <span className="relative hidden lg:inline">{a.rotulo}</span>
              </button>
            );
          })}
        </div>
        </nav>
        {aba === "visao" && <VisaoGeral abrir={abrir} onModo={(modo) => setSimulacao(modo === "simulacao")} />}
        {aba === "disparos" && <Disparos />}
        {aba === "grupo" && <Grupo />}
        {aba === "rotinas" && <Rotinas />}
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
