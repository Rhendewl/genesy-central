"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { CheckSquare, Plus, Search, X } from "lucide-react";
import { useGlobalStore } from "@/store";
import { useGideonDockStore } from "@/store/gideon-dock";
import { useCelular } from "@/hooks/useCelular";
import { useCurrentMember } from "@/context/CurrentMemberContext";
import { canSeeModule, moduleForLocation, visibleAreas, type NavArea, type NavAreaId } from "@/lib/navigation/areas";
import { contornoDoDock, ladosDoDock } from "@/lib/navigation/dock-celular";
import { GideonOrb } from "@/components/gideon/GideonOrb";
import { openCommandMenu } from "@/components/layout/CommandMenu";
import { ATALHOS_DE_CRIACAO, MODULOS, pedirNovaTarefa } from "@/components/inicio/atalhos";
import { LenteDeVidro } from "./LenteDeVidro";
import "@/components/gideon/gideon.css";
import "./dock-celular.css";

// ─────────────────────────────────────────────────────────────────────────────
// DockCelular
//
// Navegação abaixo de 768 px: áreas dos dois lados e o Gideon no centro exato,
// dentro de um recorte da barra. Tocar numa área abre os módulos dela logo acima.
// Quem não vê o Gideon tem o "Criar" no centro. Configurações, tema e sair ficam
// na foto do perfil (FotoMenu, no Início).
//
// Some com janela aberta, com o teclado e quando a tela tem barra fixa embaixo
// (regra :has em dock-celular.css).
// ─────────────────────────────────────────────────────────────────────────────

const MOLA = { type: "spring" as const, stiffness: 420, damping: 36 };
const ALTURA = 66;
const ORBE = 62;
const RECORTE = 38;
const CAMPO = "textarea, [contenteditable='true'], input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]):not([type=color]):not([type=file])";

type Aberto = NavAreaId | "criar" | null;

export function DockCelular() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const celular = useCelular();
  const canvasMode = useGlobalStore(s => s.canvasMode);
  const comJanela = useGlobalStore(s => s.modalCount > 0);
  const gideon = useGideonDockStore(s => s.gideon);
  const { member, isOwner, isLoading } = useCurrentMember();
  const [aberto, setAberto] = useState<Aberto>(null);
  const [digitando, setDigitando] = useState(false);
  const [busca, setBusca] = useState("");
  const [largura, setLargura] = useState(0);

  const areas = useMemo(() => visibleAreas({ isOwner, member }), [isOwner, member]);
  const [esquerda, direita] = useMemo(() => ladosDoDock(areas), [areas]);
  const atual = moduleForLocation(pathname, busca, areas);
  const fechar = useCallback(() => setAberto(null), []);

  // A aba (?tab=) não muda o pathname: relê a busca a cada rota e ao abrir uma área.
  useEffect(() => { setBusca(window.location.search); setAberto(null); }, [pathname]);
  useEffect(() => { if (aberto) setBusca(window.location.search); }, [aberto]);

  // Mede a barra sempre que ela monta ou a tela gira: o recorte acompanha o centro.
  const observador = useRef<ResizeObserver | null>(null);
  const medir = useCallback((el: HTMLDivElement | null) => {
    observador.current?.disconnect();
    if (!el) return;
    setLargura(el.offsetWidth);
    observador.current = new ResizeObserver(() => setLargura(el.offsetWidth));
    observador.current.observe(el);
  }, []);

  useEffect(() => {
    const entrou = (e: FocusEvent) => { if ((e.target as HTMLElement | null)?.matches?.(CAMPO)) setDigitando(true); };
    const saiu = () => window.setTimeout(() => setDigitando(!!document.activeElement?.matches(CAMPO)), 80);
    document.addEventListener("focusin", entrou);
    document.addEventListener("focusout", saiu);
    return () => { document.removeEventListener("focusin", entrou); document.removeEventListener("focusout", saiu); };
  }, []);

  useEffect(() => {
    if (!aberto) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") fechar(); };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [aberto, fechar]);

  if (!celular || canvasMode || isLoading || areas.length === 0) return null;

  const ir = (href: string) => { fechar(); router.push(href); };
  const tocar = (area: NavArea) => {
    if (area.modules.length > 1) { setAberto(v => (v === area.id ? null : area.id)); return; }
    const { href } = area.modules[0];
    if (href === pathname) { fechar(); window.scrollTo({ top: 0, behavior: "smooth" }); } else ir(href);
  };

  const areaAberta = areas.find(a => a.id === aberto);
  // Administrador espera o Gideon carregar: não mostra o "Criar" piscando no lugar dele.
  const temGideon = isOwner === true || member?.role === "admin";
  const escondido = comJanela || digitando;
  const contorno = largura ? contornoDoDock(largura, ALTURA, RECORTE) : "";
  const centro = largura / 2;

  const icone = (area: NavArea) => {
    const ativo = aberto ? aberto === area.id : atual?.area.id === area.id;
    return (
      <button key={area.id} type="button" className="dk-item" data-ativo={ativo} aria-label={area.label} aria-current={atual?.area.id === area.id ? "page" : undefined} aria-expanded={area.modules.length > 1 ? aberto === area.id : undefined} onClick={() => tocar(area)}>
        <area.icon size={22} strokeWidth={ativo ? 2 : 1.7} />
      </button>
    );
  };

  return (
    <div className="dk md:hidden" data-escondido={escondido}>
      <AnimatePresence>
        {aberto && <motion.div key="fundo" className="dk-fundo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={fechar} aria-hidden="true" />}
      </AnimatePresence>
      <div className="dk-esmaece" aria-hidden="true" />
      <nav className="dk-base" aria-label="Navegação principal">
        <AnimatePresence mode="wait">
          {aberto && (
            <motion.div key={aberto} className="dk-vidro dk-bandeja" initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98, transition: { duration: 0.12 } }} transition={MOLA}>
              <div className="dk-topo">
                <b>{areaAberta?.label ?? "Criar"}</b>
                <button type="button" aria-label="Buscar módulo" onClick={() => { fechar(); openCommandMenu(); }}><Search size={17} /></button>
              </div>
              <div className="dk-grade">
                {areaAberta
                  ? areaAberta.modules.map((m, i) => <Modulo key={m.id} ordem={i} rotulo={m.label} icone={m.icon} ativo={atual?.mod.id === m.id} onClick={() => ir(m.href)} />)
                  : <>
                      {canSeeModule(MODULOS.get("tarefas")!, { isOwner, member }) && <Modulo ordem={0} rotulo="Tarefa" icone={CheckSquare} onClick={() => { fechar(); pedirNovaTarefa(pathname, router.push); }} />}
                      {ATALHOS_DE_CRIACAO.filter(a => canSeeModule(MODULOS.get(a.modulo)!, { isOwner, member })).map((a, i) => <Modulo key={a.modulo} ordem={i + 1} rotulo={a.rotulo} icone={a.icone} onClick={() => ir(a.href)} />)}
                    </>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div ref={medir} className="dk-barra" style={{ height: ALTURA }}>
          {contorno && (
            <>
              <div className="dk-barra-vidro" style={{ clipPath: `path("${contorno}")` }} />
              <svg className="dk-fio" width={largura} height={ALTURA} aria-hidden="true">
                <defs>
                  <radialGradient id="dk-luz" gradientUnits="userSpaceOnUse" cx={centro} cy={ALTURA / 2} r="78">
                    <stop offset=".42" stopColor="#4cc8ff" stopOpacity=".75" />
                    <stop offset=".58" stopColor="#25a5ff" stopOpacity=".32" />
                    <stop offset="1" stopColor="#25a5ff" stopOpacity="0" />
                  </radialGradient>
                  <filter id="dk-brilho" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="4" /></filter>
                </defs>
                <path d={contorno} fill="none" stroke="url(#dk-luz)" strokeWidth="4" filter="url(#dk-brilho)" opacity=".6" />
                <path d={contorno} fill="none" stroke="var(--dk-fio)" />
                <path d={contorno} fill="none" stroke="url(#dk-luz)" strokeWidth="1.2" />
              </svg>
            </>
          )}
          <div className="dk-itens">
            <div>{esquerda.map(icone)}</div>
            <div>{direita.map(icone)}</div>
          </div>
          <div className="dk-centro" style={{ width: ORBE, height: ORBE }}>
            {temGideon ? (
              <>
                {gideon?.aceso && <span className="gideon-pulso dk-pulso" aria-hidden="true" />}
                <LenteDeVidro tamanho={ORBE} />
                <motion.button type="button" className="dk-orbe gideon-vidro" whileTap={{ scale: 0.93 }} aria-label={gideon && gideon.avisos > 0 ? `Gideon: ${gideon.avisos} notificações novas` : "Abrir Gideon"} onClick={() => { fechar(); gideon?.alternar(); }}>
                  <GideonOrb variante="botao" size={ORBE} pensando={gideon?.pensando} />
                </motion.button>
                {gideon && gideon.avisos > 0 && <span className="dk-selo" style={{ background: gideon.urgente ? "#ef4444" : "#f59e0b" }} aria-hidden="true">{gideon.avisos > 9 ? "9+" : gideon.avisos}</span>}
              </>
            ) : (
              <motion.button type="button" className="dk-criar" whileTap={{ scale: 0.93 }} aria-label="Criar" aria-expanded={aberto === "criar"} onClick={() => setAberto(v => (v === "criar" ? null : "criar"))}>
                {aberto === "criar" ? <X size={24} /> : <Plus size={26} />}
              </motion.button>
            )}
          </div>
        </div>
      </nav>
    </div>
  );
}

function Modulo({ rotulo, icone: Icone, ativo = false, ordem, onClick }: { rotulo: string; icone: React.ElementType; ativo?: boolean; ordem: number; onClick: () => void }) {
  return (
    <motion.button type="button" className="dk-mod" data-ativo={ativo} aria-current={ativo ? "page" : undefined} onClick={onClick} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...MOLA, delay: ordem * 0.02 }}>
      <span><Icone size={20} strokeWidth={1.7} /></span>{rotulo}
    </motion.button>
  );
}
