"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FlipHorizontal2, Minus, Pause, Play, Plus, RotateCcw, X } from "lucide-react";
import { useModalOpen } from "@/hooks/useModalOpen";
import "./ritmo.css";

const CHAVE = "ritmo-teleprompter";
const limitar = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
type Ajuste = { vel: number; corpo: number; espelho: boolean };

function lerAjuste(): Ajuste {
  const padrao = { vel: 4, corpo: window.innerWidth < 640 ? 34 : 52, espelho: false };
  try { return { ...padrao, ...(JSON.parse(localStorage.getItem(CHAVE) ?? "{}") as Partial<Ajuste>) }; } catch { return padrao; }
}

/** Texto rolando em tela cheia, com contagem antes de começar. A tela não apaga enquanto está aberto. */
export function Teleprompter({ titulo, texto, onFechar, onGravei }: { titulo: string; texto: string; onFechar: () => void; onGravei?: () => void }) {
  const area = useRef<HTMLDivElement>(null);
  const barra = useRef<HTMLElement>(null);
  const principal = useRef<HTMLButtonElement>(null);
  const [ajuste, setAjuste] = useState<Ajuste>(lerAjuste);
  const [estado, setEstado] = useState<"parado" | "conta" | "rolando" | "fim">("parado");
  const [conta, setConta] = useState(3);
  const vel = useRef(ajuste.vel);
  useModalOpen(true);

  const mudar = (parte: Partial<Ajuste>) => setAjuste((a) => {
    const novo = { ...a, ...parte };
    try { localStorage.setItem(CHAVE, JSON.stringify(novo)); } catch { /* sem armazenamento, vale só agora */ }
    return novo;
  });
  useEffect(() => { vel.current = ajuste.vel; }, [ajuste.vel]);

  const marcar = useCallback(() => {
    const el = area.current;
    if (el && barra.current) barra.current.style.transform = `scaleX(${el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight)})`;
  }, []);

  useEffect(() => {
    if (estado !== "conta") return;
    if (conta === 0) { setEstado("rolando"); return; }
    const t = setTimeout(() => setConta((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [estado, conta]);

  useEffect(() => {
    if (estado !== "rolando") return;
    const el = area.current;
    if (!el) return;
    let id = 0, antes = 0, pos = el.scrollTop;
    const passo = (t: number) => {
      // O dedo pode ter movido o texto: continua de onde ele deixou.
      if (Math.abs(el.scrollTop - pos) > 3) pos = el.scrollTop;
      if (antes) pos += Math.min(0.1, (t - antes) / 1000) * (10 + vel.current * 12);
      antes = t;
      el.scrollTop = pos;
      if (pos >= el.scrollHeight - el.clientHeight - 1) { setEstado("fim"); return; }
      id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [estado]);

  // Tela acesa enquanto grava; o sistema solta a trava quando a aba some, então pede de novo na volta.
  useEffect(() => {
    let trava: { release: () => Promise<void> } | null = null, vivo = true;
    const pedir = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try {
        const nova = await navigator.wakeLock.request("screen");
        if (vivo) trava = nova; else void nova.release();
      } catch { /* aparelho em economia de energia */ }
    };
    void pedir();
    document.addEventListener("visibilitychange", pedir);
    return () => { vivo = false; document.removeEventListener("visibilitychange", pedir); void trava?.release().catch(() => undefined); };
  }, []);

  const tocar = useCallback(() => {
    if (estado === "rolando" || estado === "conta") { setEstado("parado"); return; }
    if (estado === "fim" && area.current) area.current.scrollTop = 0;
    if ((area.current?.scrollTop ?? 0) < 4) { setConta(3); setEstado("conta"); } else setEstado("rolando");
  }, [estado]);

  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null, rolagem = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    principal.current?.focus();
    return () => { document.body.style.overflow = rolagem; antes?.focus?.(); };
  }, []);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFechar();
      if (e.key === " " && (e.target as HTMLElement).tagName !== "BUTTON") { e.preventDefault(); tocar(); }
      if (e.key !== "Tab") return;
      const todos = Array.from(document.querySelectorAll<HTMLElement>(".tp button"));
      const fim = todos[todos.length - 1];
      if (e.shiftKey && document.activeElement === todos[0]) { e.preventDefault(); fim?.focus(); }
      else if (!e.shiftKey && document.activeElement === fim) { e.preventDefault(); todos[0]?.focus(); }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onFechar, tocar]);

  const andando = estado === "rolando" || estado === "conta";
  return createPortal(
    <div className="tp" role="dialog" aria-modal="true" aria-label={`Teleprompter: ${titulo}`}>
      <div className="tp-topo"><span className="truncate">{titulo}</span><button type="button" className="tp-b" onClick={onFechar} aria-label="Fechar teleprompter"><X size={20} /></button></div>
      <div className="tp-barra"><i ref={barra} /></div>
      <div ref={area} className={`tp-texto${ajuste.espelho ? " esp" : ""}`} style={{ fontSize: ajuste.corpo }} onScroll={marcar} onClick={tocar}>
        {texto.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}
      </div>
      {estado === "conta" && conta > 0 && <div className="tp-conta" aria-live="assertive" onClick={tocar}>{conta}</div>}
      <div className="tp-pe">
        {estado === "fim" && onGravei
          ? <><button type="button" className="tp-b" onClick={tocar}><RotateCcw size={18} />De novo</button><button type="button" className="tp-b p" onClick={onGravei}>Já gravei</button></>
          : <button ref={principal} type="button" className="tp-b p" onClick={tocar}>{andando ? <><Pause size={18} />Pausar</> : estado === "fim" ? <><RotateCcw size={18} />De novo</> : <><Play size={18} />Começar</>}</button>}
        <div className="tp-par"><button type="button" className="tp-b" aria-label="Mais devagar" onClick={() => mudar({ vel: limitar(ajuste.vel - 1, 1, 10) })}><Minus size={18} /></button><span>Velocidade {ajuste.vel}</span><button type="button" className="tp-b" aria-label="Mais rápido" onClick={() => mudar({ vel: limitar(ajuste.vel + 1, 1, 10) })}><Plus size={18} /></button></div>
        <div className="tp-par"><button type="button" className="tp-b" aria-label="Letra menor" onClick={() => mudar({ corpo: limitar(ajuste.corpo - 4, 22, 92) })}><Minus size={18} /></button><span>Letra {ajuste.corpo}</span><button type="button" className="tp-b" aria-label="Letra maior" onClick={() => mudar({ corpo: limitar(ajuste.corpo + 4, 22, 92) })}><Plus size={18} /></button></div>
        <button type="button" className="tp-b" aria-pressed={ajuste.espelho} onClick={() => mudar({ espelho: !ajuste.espelho })}><FlipHorizontal2 size={18} />Espelhar</button>
      </div>
    </div>,
    document.body,
  );
}
