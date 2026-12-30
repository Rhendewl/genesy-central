"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, FlipHorizontal2, FlipVertical2, Loader2, Maximize2, Minimize2, Minus, Pause, PenLine, Play, Plus, RotateCcw, ScrollText, Timer, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import "./teleprompter.css";

/** Um texto pra ler: vem de uma pauta (reel) ou foi escrito direto aqui. */
export type Roteiro = { id: string; titulo: string; texto: string; sub?: string; pautaId?: string; proprio?: boolean };

type Ajuste = { vel: number; corpo: number; cor: Cor; espH: boolean; espV: boolean; timer: number };
type Cor = "verde" | "amarelo" | "vermelho" | "branco";
const CORES: Array<{ id: Cor; nome: string; hex: string }> = [
  { id: "verde", nome: "Verde vivo", hex: "#3dff6e" }, { id: "amarelo", nome: "Amarelo", hex: "#ffd60a" },
  { id: "vermelho", nome: "Vermelho", hex: "#ff453a" }, { id: "branco", nome: "Branco", hex: "#ffffff" },
];
const TIMERS = [0, 3, 5, 10];
const CHAVE = "ritmo-teleprompter-v2";
const limitar = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
/** Velocidade 1 a 10 em palavras por segundo (fala natural fica perto de 2,2). */
const pps = (vel: number) => 1.15 + (vel - 1) * 0.26;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

function lerAjuste(): Ajuste {
  const padrao: Ajuste = { vel: 5, corpo: typeof window !== "undefined" && window.innerWidth < 640 ? 34 : 50, cor: "verde", espH: false, espV: false, timer: 3 };
  try { return { ...padrao, ...(JSON.parse(localStorage.getItem(CHAVE) ?? "{}") as Partial<Ajuste>) }; } catch { return padrao; }
}

/**
 * Teleprompter "Palco": o texto ocupa o espaço todo e os controles ficam num dock de vidro que some
 * enquanto rola. Na aba, escolhe o roteiro (pauta ou escrito aqui); da pauta, abre já em tela inteira.
 */
export function TeleprompterPalco({ roteiros, inicialId, sempreCheio = false, onFechar, onGravei, onSalvo }: {
  roteiros: Roteiro[]; inicialId?: string;
  /** Aberto pela pauta: começa e fica em tela inteira; fechar sai do teleprompter. */
  sempreCheio?: boolean; onFechar?: () => void;
  /** Chega ao fim de um roteiro de pauta: "Já gravei". */
  onGravei?: (pautaId: string) => void;
  /** Roteiro próprio criado, editado ou apagado. */
  onSalvo?: () => void;
}) {
  const [atualId, setAtualId] = useState(inicialId ?? roteiros[0]?.id ?? "");
  const atual = roteiros.find((r) => r.id === atualId) ?? roteiros[0];
  const [aj, setAj] = useState<Ajuste>(lerAjuste);
  const [estado, setEstado] = useState<"parado" | "conta" | "rolando" | "fim">("parado");
  const [conta, setConta] = useState(0);
  const [cheio, setCheio] = useState(sempreCheio);
  const [quieto, setQuieto] = useState(false);
  const [pop, setPop] = useState(false);
  const [editor, setEditor] = useState<null | { id?: string; titulo: string; texto: string }>(null);
  const [progresso, setProgresso] = useState(0);
  const area = useRef<HTMLDivElement | null>(null);
  const pos = useRef(0);
  const velRef = useRef(aj.vel);
  useEffect(() => { velRef.current = aj.vel; }, [aj.vel]);
  useEffect(() => { if (!roteiros.some((r) => r.id === atualId) && roteiros[0]) setAtualId(roteiros[0].id); }, [roteiros, atualId]);

  const mudar = (parte: Partial<Ajuste>) => setAj((a) => {
    const novo = { ...a, ...parte };
    try { localStorage.setItem(CHAVE, JSON.stringify(novo)); } catch { /* sem armazenamento, vale só agora */ }
    return novo;
  });
  const palavras = useMemo(() => (atual?.texto.trim().split(/\s+/).filter(Boolean).length ?? 0), [atual?.texto]);
  const duracao = palavras / pps(aj.vel);
  const cor = CORES.find((c) => c.id === aj.cor)?.hex ?? "#fff";

  // O nó do texto troca quando entra ou sai da tela inteira (portal): guarda e devolve a posição.
  const ligarArea = useCallback((el: HTMLDivElement | null) => { area.current = el; if (el) el.scrollTop = pos.current; }, []);
  const medir = useCallback(() => {
    const el = area.current; if (!el) return;
    pos.current = el.scrollTop;
    setProgresso(el.scrollTop / Math.max(1, el.scrollHeight - el.clientHeight));
  }, []);
  useLayoutEffect(() => { pos.current = 0; if (area.current) area.current.scrollTop = 0; setProgresso(0); setEstado("parado"); }, [atualId]);

  useEffect(() => {
    if (estado !== "conta") return;
    if (conta <= 0) { setEstado("rolando"); return; }
    const t = setTimeout(() => setConta((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [estado, conta]);

  useEffect(() => {
    if (estado !== "rolando") return;
    let id = 0, antes = 0;
    const passo = (t: number) => {
      const el = area.current;
      if (el) {
        // O dedo pode ter movido o texto: continua de onde ele deixou.
        if (Math.abs(el.scrollTop - pos.current) > 3) pos.current = el.scrollTop;
        const curso = el.scrollHeight - el.clientHeight;
        const pxs = curso / Math.max(4, palavras / pps(velRef.current));
        if (antes) pos.current += Math.min(0.1, (t - antes) / 1000) * pxs;
        antes = t;
        el.scrollTop = pos.current;
        setProgresso(pos.current / Math.max(1, curso));
        if (pos.current >= curso - 1) { setEstado("fim"); return; }
      }
      id = requestAnimationFrame(passo);
    };
    id = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(id);
  }, [estado, palavras]);

  // Tela acesa enquanto lê; o sistema solta a trava quando a aba some, então pede de novo na volta.
  useEffect(() => {
    if (estado !== "rolando" && estado !== "conta" && !cheio) return;
    let trava: { release: () => Promise<void> } | null = null, vivo = true;
    const pedir = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      try { const nova = await navigator.wakeLock.request("screen"); if (vivo) trava = nova; else void nova.release(); } catch { /* economia de energia */ }
    };
    void pedir();
    document.addEventListener("visibilitychange", pedir);
    return () => { vivo = false; document.removeEventListener("visibilitychange", pedir); void trava?.release().catch(() => undefined); };
  }, [estado, cheio]);

  const tocar = useCallback(() => {
    if (estado === "rolando" || estado === "conta") { setEstado("parado"); return; }
    if (estado === "fim" && area.current) { area.current.scrollTop = 0; pos.current = 0; }
    if (pos.current < 4 && aj.timer > 0) { setConta(aj.timer); setEstado("conta"); } else setEstado("rolando");
  }, [estado, aj.timer]);
  const reiniciar = () => { setEstado("parado"); pos.current = 0; if (area.current) area.current.scrollTop = 0; setProgresso(0); };

  const entrarCheio = useCallback((on: boolean) => {
    if (sempreCheio && !on) { onFechar?.(); return; }
    setCheio(on);
    try {
      if (on && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined);
      if (!on && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    } catch { /* o navegador não deixa: fica a tela inteira da página */ }
  }, [sempreCheio, onFechar]);
  useEffect(() => {
    const saiu = () => { if (!document.fullscreenElement && cheio && !sempreCheio) setCheio(false); };
    document.addEventListener("fullscreenchange", saiu);
    return () => document.removeEventListener("fullscreenchange", saiu);
  }, [cheio, sempreCheio]);
  useEffect(() => {
    if (!sempreCheio) return;
    try { if (!document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => undefined); } catch { /* idem */ }
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = rolagem; if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); };
  }, [sempreCheio]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (editor || alvo.tagName === "INPUT" || alvo.tagName === "TEXTAREA") return;
      if (e.key === " " && alvo.tagName !== "BUTTON") { e.preventDefault(); tocar(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); mudar({ vel: limitar(aj.vel + 1, 1, 10) }); }
      else if (e.key === "ArrowDown") { e.preventDefault(); mudar({ vel: limitar(aj.vel - 1, 1, 10) }); }
      else if (e.key === "Escape" && cheio) entrarCheio(false);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // Começou a rolar: os controles somem na hora. Voltam ao mexer o mouse (computador) ou ao tocar na
  // tela (celular) e somem de novo depois de 2,5 s parados.
  const sono = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const acordar = useCallback(() => { setQuieto(false); clearTimeout(sono.current); sono.current = setTimeout(() => setQuieto(true), 2500); }, []);
  useEffect(() => {
    if (estado !== "rolando") { clearTimeout(sono.current); setQuieto(false); return; }
    setQuieto(true);
    const mexeu = (e: PointerEvent) => { if (e.pointerType === "mouse") acordar(); };
    window.addEventListener("pointermove", mexeu);
    return () => { clearTimeout(sono.current); window.removeEventListener("pointermove", mexeu); };
  }, [estado, acordar]);
  const ponteiro = useRef("mouse");

  async function salvar() {
    if (!editor) return;
    const corpo = { titulo: editor.titulo, texto: editor.texto };
    if (!corpo.texto.trim()) { toast.error("Escreva o roteiro."); return; }
    try {
      const res = await fetch(editor.id ? `/api/ritmo/roteiros/${editor.id}` : "/api/ritmo/roteiros", { method: editor.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? "Não deu pra salvar.");
      setEditor(null); onSalvo?.();
      if (d.roteiro?.id) setTimeout(() => setAtualId(`r:${d.roteiro.id}`), 300);
      toast.success(editor.id ? "Roteiro atualizado." : "Roteiro salvo. Já está no palco.");
    } catch (e) { toast.error((e as Error).message); }
  }
  async function apagar(id: string) {
    const res = await fetch(`/api/ritmo/roteiros/${id}`, { method: "DELETE" });
    if (!res.ok) { toast.error("Não deu pra apagar."); return; }
    setEditor(null); onSalvo?.(); toast.success("Roteiro apagado.");
  }

  const andando = estado === "rolando" || estado === "conta";
  const pauta = roteiros.filter((r) => !r.proprio), meus = roteiros.filter((r) => r.proprio);
  const item = (r: Roteiro) => (
    <div key={r.id} className={`tpp-op${r.id === atual?.id ? " on" : ""}`}>
      <button type="button" onClick={() => { setAtualId(r.id); setPop(false); }}><b>{r.titulo}</b>{r.sub && <small>{r.sub}</small>}</button>
      {r.proprio && <button type="button" className="tpp-op-ed" aria-label={`Editar ${r.titulo}`} onClick={() => { setPop(false); setEditor({ id: r.id.slice(2), titulo: r.titulo, texto: r.texto }); }}><PenLine size={15} /></button>}
    </div>
  );

  const palco: ReactNode = (
    <div className={`tpp${cheio ? " cheio" : ""}${andando ? " rolando" : ""}${quieto ? " quieto" : ""}`} style={{ color: cor }}>
      <div ref={ligarArea} className="tpp-texto" onScroll={medir} onPointerDown={(e) => { ponteiro.current = e.pointerType; }} onClick={() => { setPop(false); if (ponteiro.current !== "mouse" && estado === "rolando" && quieto) { acordar(); return; } tocar(); }} style={{ fontSize: aj.corpo }}>
        <div className="tpp-in" style={{ transform: aj.espH && aj.espV ? "scale(-1,-1)" : aj.espH ? "scaleX(-1)" : aj.espV ? "scaleY(-1)" : undefined }}>
          {atual ? atual.texto.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>) : <p className="tpp-vazio">Sem roteiro. Escreva um novo ou marque um reel na fila.</p>}
        </div>
      </div>
      <div className="tpp-sombra" aria-hidden />
      <div className="tpp-guia" aria-hidden><i /></div>
      <div className="tpp-prog" style={{ transform: `scaleX(${progresso})` }} aria-hidden />

      <div className="tpp-sup">
        {!sempreCheio ? <div className="tpp-escw">
          <button type="button" className="tpp-esc tpp-vidro" aria-expanded={pop} onClick={() => setPop((v) => !v)}><ScrollText size={17} /><span>{atual?.titulo ?? "Escolher roteiro"}</span><ChevronDown size={16} /></button>
          {pop && <div className="tpp-pop tpp-vidro">
            <button type="button" className="tpp-novo" onClick={() => { setPop(false); setEditor({ titulo: "", texto: "" }); }}><Plus size={17} />Escrever novo roteiro</button>
            {meus.length > 0 && <><div className="tpp-pop-rot">Seus roteiros</div>{meus.map(item)}</>}
            {pauta.length > 0 && <><div className="tpp-pop-rot">Da pauta</div>{pauta.map(item)}</>}
          </div>}
        </div> : <span className="tpp-esc tpp-vidro tpp-titulo"><ScrollText size={17} /><span>{atual?.titulo}</span></span>}
        <span className="tpp-dur tpp-vidro"><Timer size={15} />{andando || progresso > 0 ? `${mmss(duracao * (1 - progresso))} restantes` : mmss(duracao)}</span>
        {cheio && <button type="button" className="tpp-sair tpp-vidro" onClick={() => entrarCheio(false)} aria-label={sempreCheio ? "Fechar o teleprompter" : "Sair da tela inteira"}>{sempreCheio ? <X size={20} /> : <Minimize2 size={20} />}</button>}
      </div>

      {estado === "conta" && conta > 0 && <div className="tpp-conta" aria-live="assertive" onClick={tocar}><span key={conta}>{conta}</span></div>}
      {estado === "fim" && <div className="tpp-fim">
        <b>Fim do roteiro</b>
        <div><button type="button" className="tpp-bt" onClick={reiniciar}><RotateCcw size={17} />Ler de novo</button>{atual?.pautaId && onGravei && <button type="button" className="tpp-bt p" onClick={() => onGravei(atual.pautaId!)}><Check size={17} />Já gravei</button>}</div>
      </div>}

      <div className="tpp-dock tpp-vidro" role="toolbar" aria-label="Controles do teleprompter" onPointerDown={() => { if (estado === "rolando") acordar(); }}>
        <div className="tpp-g">
          <button type="button" className="tpp-c" onClick={reiniciar} aria-label="Voltar ao começo"><RotateCcw size={18} /></button>
          <button type="button" className="tpp-play" onClick={tocar} aria-label={andando ? "Pausar" : "Começar"}>{andando ? <Pause size={22} /> : <Play size={22} />}</button>
          <span className="tpp-sep" />
          <div className="tpp-par" aria-label="Velocidade"><button type="button" className="tpp-c" onClick={() => mudar({ vel: limitar(aj.vel - 1, 1, 10) })} aria-label="Mais devagar"><Minus size={17} /></button><b>{aj.vel}<small>VELOC.</small></b><button type="button" className="tpp-c" onClick={() => mudar({ vel: limitar(aj.vel + 1, 1, 10) })} aria-label="Mais rápido"><Plus size={17} /></button></div>
          <span className="tpp-sep" />
          <div className="tpp-par" aria-label="Tamanho da letra"><button type="button" className="tpp-c" onClick={() => mudar({ corpo: limitar(aj.corpo - 4, 22, 96) })} aria-label="Letra menor"><Minus size={17} /></button><b>{aj.corpo}<small>LETRA</small></b><button type="button" className="tpp-c" onClick={() => mudar({ corpo: limitar(aj.corpo + 4, 22, 96) })} aria-label="Letra maior"><Plus size={17} /></button></div>
        </div>
        <span className="tpp-sep tpp-sep-g" />
        <div className="tpp-g">
          <div className="tpp-cores" role="radiogroup" aria-label="Cor da letra">{CORES.map((c) => <button key={c.id} type="button" role="radio" aria-checked={aj.cor === c.id} aria-label={c.nome} title={c.nome} className={aj.cor === c.id ? "on" : ""} style={{ background: c.hex }} onClick={() => mudar({ cor: c.id })} />)}</div>
          <span className="tpp-sep" />
          <button type="button" className={`tpp-c${aj.espH ? " on" : ""}`} aria-pressed={aj.espH} onClick={() => mudar({ espH: !aj.espH })} title="Espelhar"><FlipHorizontal2 size={18} /></button>
          <button type="button" className={`tpp-c${aj.espV ? " on" : ""}`} aria-pressed={aj.espV} onClick={() => mudar({ espV: !aj.espV })} title="Inverter"><FlipVertical2 size={18} /></button>
          <button type="button" className="tpp-tm" onClick={() => mudar({ timer: TIMERS[(TIMERS.indexOf(aj.timer) + 1) % TIMERS.length] })} title="Contagem antes de começar"><Timer size={17} />{aj.timer ? `${aj.timer} s` : "Sem"}</button>
          {!sempreCheio && <button type="button" className="tpp-cheio" onClick={() => entrarCheio(!cheio)} aria-label={cheio ? "Sair da tela inteira" : "Tela inteira"}>{cheio ? <Minimize2 size={18} /> : <Maximize2 size={18} />}<span>{cheio ? "Sair" : "Tela inteira"}</span></button>}
        </div>
      </div>
    </div>
  );

  return <>
    {cheio && typeof document !== "undefined" ? createPortal(palco, document.body) : palco}
    {cheio && !sempreCheio && <div className="tpp-lugar" aria-hidden />}
    {editor && typeof document !== "undefined" && createPortal(
      <div className="tpp-ed-veu" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditor(null); }}>
        <div className="tpp-ed" role="dialog" aria-modal="true" aria-label={editor.id ? "Editar roteiro" : "Escrever novo roteiro"}>
          <header><b>{editor.id ? "Editar roteiro" : "Escrever novo roteiro"}</b><button type="button" className="tpp-c" onClick={() => setEditor(null)} aria-label="Fechar"><X size={18} /></button></header>
          <input autoFocus value={editor.titulo} onChange={(e) => setEditor({ ...editor, titulo: e.target.value })} placeholder="Título (opcional)" maxLength={140} />
          <textarea value={editor.texto} onChange={(e) => setEditor({ ...editor, texto: e.target.value })} placeholder="Escreva ou cole o texto. Deixe uma linha em branco entre os parágrafos." />
          <footer>
            <small>{editor.texto.trim() ? `${editor.texto.trim().split(/\s+/).length} palavras · ${mmss(editor.texto.trim().split(/\s+/).length / pps(aj.vel))} na velocidade ${aj.vel}` : "O roteiro fica salvo aqui no teleprompter, fora da fila de pautas."}</small>
            {editor.id && <button type="button" className="tpp-bt-l" onClick={() => void apagar(editor.id!)}><Trash2 size={16} />Apagar</button>}
            <button type="button" className="tpp-bt-l p" onClick={() => void salvar()}>{editor.id ? "Salvar" : "Salvar e abrir"}</button>
          </footer>
        </div>
      </div>, document.body)}
  </>;
}

/** A aba Teleprompter: reels da fila mais os roteiros escritos aqui. */
export function TeleprompterAba({ pautas, onGravei }: { pautas: Roteiro[]; onGravei: (pautaId: string) => void }) {
  const [meus, setMeus] = useState<Roteiro[] | null>(null);
  const carregar = useCallback(() => {
    fetch("/api/ritmo/roteiros", { cache: "no-store" }).then((r) => r.json())
      .then((d: { roteiros?: Array<{ id: string; titulo: string; texto: string; updated_at: string }> }) => setMeus((d.roteiros ?? []).map((r) => ({ id: `r:${r.id}`, titulo: r.titulo || "Sem título", texto: r.texto, sub: `escrito por você · ${new Date(r.updated_at).toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "")}`, proprio: true }))))
      .catch(() => setMeus([]));
  }, []);
  useEffect(() => { carregar(); }, [carregar]);
  if (!meus) return <div className="grid min-h-[50vh] place-items-center"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div>;
  return <div className="tpp-aba"><TeleprompterPalco roteiros={[...meus, ...pautas]} inicialId={pautas[0]?.id ?? meus[0]?.id} onGravei={onGravei} onSalvo={carregar} /></div>;
}
