"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent } from "framer-motion";
import { CheckSquare, Plus, Search, X } from "lucide-react";
import { useGlobalStore } from "@/store";
import { useGideonDockStore } from "@/store/gideon-dock";
import { useCelular } from "@/hooks/useCelular";
import { useCurrentMember } from "@/context/CurrentMemberContext";
import { canSeeModule, moduleForLocation, visibleAreas, type NavArea, type NavAreaId } from "@/lib/navigation/areas";
import { ladosDoDock } from "@/lib/navigation/dock-celular";
import { contornoDoDock, contornoRecolhendo, VAO_DO_PAINEL } from "@/lib/navigation/dock-contorno";
import { useRecolherAoRolar } from "@/hooks/useRecolherAoRolar";
import { GideonNoDock } from "@/components/gideon/GideonNoDock";
import { openCommandMenu } from "@/components/layout/CommandMenu";
import { ATALHOS_DE_CRIACAO, MODULOS, pedirNovaTarefa } from "@/components/inicio/atalhos";
import { FioDoDock } from "./FioDoDock";
import { VidroDoDock } from "./VidroDoDock";
import "./dock-celular.css";

// ─────────────────────────────────────────────────────────────────────────────
// DockCelular
//
// Navegação abaixo de 768 px: áreas dos dois lados e o Gideon no centro exato,
// dentro de um recorte da barra. Tocar numa área faz o painel de módulos nascer do
// ícone, numa forma só com o dock (fusão), com os itens em cascata.
// Quem não vê o Gideon tem o "Criar" no centro. Configurações, tema e sair ficam
// na foto do perfil (FotoMenu, no Início).
//
// Rolar a página para baixo recolhe a barra dentro do orbe; para cima, abre de novo. O toque no orbe
// é sempre do Gideon.
//
// Some com janela aberta, com o teclado e quando a tela tem barra fixa embaixo
// (regra :has em dock-celular.css).
// ─────────────────────────────────────────────────────────────────────────────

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
  const oferta = useGideonDockStore(s => !!s.gideon?.aceso);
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
    barra.current = el;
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

  // ── Painel: `aberto` é o escolhido; `mostrado` continua na tela enquanto se recolhe ──
  const [mostrado, setMostrado] = useState<Aberto>(null);
  const [icone, setIcone] = useState(0);
  const [alto, setAlto] = useState(0);
  const [k, setK] = useState(0);
  const abertura = useMotionValue(0);
  const corpo = useRef<HTMLDivElement>(null);
  const barra = useRef<HTMLDivElement | null>(null);
  useMotionValueEvent(abertura, "change", setK);
  useEffect(() => {
    if (aberto) {
      const base = barra.current?.getBoundingClientRect();
      const botao = barra.current?.querySelector(`[data-area="${aberto}"]`)?.getBoundingClientRect();
      // O "Criar" fica no recorte: o painel dele nasce da barra, logo ao lado.
      if (base) setIcone(botao ? botao.left - base.left + botao.width / 2 : base.width / 2 - 62);
      abertura.jump(0);
      setMostrado(aberto);
      const anima = animate(abertura, 1, { type: "spring", stiffness: 230, damping: 24 });
      return () => anima.stop();
    }
    const anima = animate(abertura, 0, { duration: 0.24, ease: [0.4, 0, 0.2, 1], onComplete: () => setMostrado(null) });
    return () => anima.stop();
  }, [aberto, abertura]);
  useLayoutEffect(() => { if (corpo.current) setAlto(corpo.current.offsetHeight); }, [mostrado, largura]);

  // ── Recolher ao rolar: `r` vai de 0 (aberto) a 1 (só o orbe) ──
  const [recolhido, setRecolhido] = useRecolherAoRolar(celular === true && !canvasMode && !aberto, pathname);
  const [r, setR] = useState(0);
  const recolher = useMotionValue(0);
  useMotionValueEvent(recolher, "change", v => setR(Math.max(0, Math.min(1, v))));
  useEffect(() => {
    const alvo = recolhido ? 1 : 0;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { recolher.jump(alvo); setR(alvo); return; }
    const anima = animate(recolher, alvo, recolhido ? { type: "spring", stiffness: 190, damping: 27 } : { type: "spring", stiffness: 210, damping: 23 });
    return () => anima.stop();
  }, [recolhido, recolher]);

  if (!celular || canvasMode || isLoading || areas.length === 0) return null;

  const ir = (href: string) => { fechar(); router.push(href); };
  const tocar = (area: NavArea) => {
    if (area.modules.length > 1) { setAberto(v => (v === area.id ? null : area.id)); return; }
    const { href } = area.modules[0];
    if (href === pathname) { fechar(); window.scrollTo({ top: 0, behavior: "smooth" }); } else ir(href);
  };

  const areaMostrada = areas.find(a => a.id === mostrado);
  // Administrador espera o Gideon carregar: não mostra o "Criar" piscando no lugar dele.
  const temGideon = isOwner === true || member?.role === "admin";
  const escondido = comJanela || digitando;
  const painel = mostrado && alto ? { icone, alto, abertura: k } : null;
  // O vidro do painel fica acima da barra: o recorte é o mesmo contorno, deslocado para dentro dele.
  const acima = painel ? Math.ceil(alto * Math.max(1, k)) + VAO_DO_PAINEL + 2 : 0;
  const contorno = !largura ? "" : painel ? contornoDoDock(largura, ALTURA, RECORTE, painel) : contornoRecolhendo(largura, ALTURA, RECORTE, r);
  // O orbe estufa de leve ao receber a barra.
  const estufa = recolhido && r < 0.999 ? 1 + 0.055 * Math.exp(-(((r - 0.88) / 0.13) ** 2)) : 1;

  /** Cada ícone é puxado para o orbe; o de fora sai primeiro e volta por último. */
  const recolhendo = (naEsquerda: boolean, i: number, total: number): React.CSSProperties | undefined => {
    if (!r || !largura) return undefined;
    const doOrbe = naEsquerda ? total - 1 - i : i;
    const c = Math.max(0, Math.min(1, (r - 0.04 - (total - 1 - doOrbe) * 0.1) / 0.46)), t = c * c * (3 - 2 * c);
    const vao = (largura / 2 - 51) / total, dist = 42 + vao * (doOrbe + 0.5);
    return {
      transform: `translateX(${(naEsquerda ? 1 : -1) * (dist - 14) * t * 0.8}px) scale(${1 - 0.6 * t})`,
      opacity: 1 - Math.min(1, t * 1.35),
      filter: t > 0.01 && t < 0.99 ? `blur(${4 * t}px)` : undefined,
      pointerEvents: t > 0.4 ? "none" : undefined,
    };
  };

  const iconeDaArea = (area: NavArea, estilo?: React.CSSProperties) => {
    const ativo = aberto ? aberto === area.id : atual?.area.id === area.id;
    return (
      <button key={area.id} data-area={area.id} type="button" className="dk-item" data-ativo={ativo} style={estilo} onFocus={() => setRecolhido(false)} aria-label={area.label} aria-current={atual?.area.id === area.id ? "page" : undefined} aria-expanded={area.modules.length > 1 ? aberto === area.id : undefined} onClick={() => tocar(area)}>
        <area.icon size={22} strokeWidth={ativo ? 2 : 1.7} />
      </button>
    );
  };

  return (
    <div className="dk dk-cores md:hidden" data-escondido={escondido}>
      <AnimatePresence>
        {aberto && <motion.div key="fundo" className="dk-fundo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={fechar} aria-hidden="true" />}
      </AnimatePresence>
      <div className="dk-esmaece" aria-hidden="true" style={{ "--dk-recolhido": r } as React.CSSProperties} />
      <nav className="dk-base" aria-label="Navegação principal">
        <div ref={medir} className="dk-barra" style={{ height: ALTURA }}>
          {largura > 0 && (
            <>
              <VidroDoDock largura={largura} altura={ALTURA} canto={ALTURA / 2} recorteX={largura / 2} recorteY={ALTURA / 2} raio={RECORTE} contorno={painel ? contornoDoDock(largura, ALTURA, RECORTE, null) : contorno} juncao={painel ? icone : null} />
              {painel && <div className="dk-vidro dk-vidro-liso" style={{ inset: `${-acima}px 0 ${ALTURA}px`, clipPath: `path("${contornoDoDock(largura, ALTURA, RECORTE, painel, acima)}")` }} />}
              <FioDoDock id="dock-celular" d={contorno} w={largura} h={ALTURA} gideon={{ x: largura / 2, y: ALTURA / 2 }} oferta={oferta}
                realce={painel && k > 0.05 ? { topo: -VAO_DO_PAINEL - alto * k, base: -VAO_DO_PAINEL, area: `inset(${-acima - 10}px -10px ${ALTURA + 1}px -10px)`, forca: Math.min(1, k) } : null} />
            </>
          )}

          {mostrado && (
            <div key={mostrado} className="dk-painel" style={{ bottom: ALTURA + VAO_DO_PAINEL, height: alto ? alto * Math.max(0, Math.min(1, k)) : undefined, opacity: aberto ? 1 : 0, pointerEvents: aberto ? "auto" : "none" }}>
              <div ref={corpo} className="dk-painel-corpo" role="group" aria-label={areaMostrada?.label ?? "Criar"}>
                {(() => {
                  const itens: Array<{ id: string; rotulo: string; icone: React.ElementType; ativo?: boolean; onClick: () => void }> = areaMostrada
                    ? areaMostrada.modules.map(m => ({ id: m.id, rotulo: m.label, icone: m.icon, ativo: atual?.mod.id === m.id, onClick: () => ir(m.href) }))
                    : [
                        ...(canSeeModule(MODULOS.get("tarefas")!, { isOwner, member }) ? [{ id: "tarefa", rotulo: "Tarefa", icone: CheckSquare, onClick: () => { fechar(); pedirNovaTarefa(pathname, router.push); } }] : []),
                        ...ATALHOS_DE_CRIACAO.filter(a => canSeeModule(MODULOS.get(a.modulo)!, { isOwner, member })).map(a => ({ id: a.modulo, rotulo: a.rotulo, icone: a.icone, onClick: () => ir(a.href) })),
                      ];
                  itens.push({ id: "buscar", rotulo: "Buscar", icone: Search, onClick: () => { fechar(); openCommandMenu(); } });
                  const ultima = Math.floor((itens.length - 1) / 4);
                  // Cascata de baixo para cima: a linha mais perto do dock entra primeiro.
                  return itens.map((item, i) => <Modulo key={item.id} {...item} atraso={0.08 + (ultima - Math.floor(i / 4)) * 0.07 + (i % 4) * 0.035} />);
                })()}
              </div>
            </div>
          )}

          <div className="dk-itens">
            <div>{esquerda.map((a, i) => iconeDaArea(a, recolhendo(true, i, esquerda.length)))}</div>
            <div>{direita.map((a, i) => iconeDaArea(a, recolhendo(false, i, direita.length)))}</div>
          </div>
          <div className="dk-centro" style={{ width: ORBE, height: ORBE, scale: estufa }}>
            {temGideon ? <GideonNoDock tamanho={ORBE} antes={fechar} /> : (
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

function Modulo({ rotulo, icone: Icone, ativo = false, atraso, onClick }: { rotulo: string; icone: React.ElementType; ativo?: boolean; atraso: number; onClick: () => void }) {
  return (
    <button type="button" className="dk-mod dk-cascata" data-ativo={ativo} aria-current={ativo ? "page" : undefined} onClick={onClick} style={{ animationDelay: `${atraso}s` }}>
      <span><Icone size={20} strokeWidth={1.7} /></span>{rotulo}
    </button>
  );
}
