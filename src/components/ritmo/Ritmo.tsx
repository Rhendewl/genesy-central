"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BarChart3, Bell, Building2, CalendarRange, Check, CircleDashed, Clapperboard, Lightbulb, GalleryHorizontalEnd, Loader2, Package, Play, Plus, Trophy, X } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { aberturaDe, diaDe, META, textoFalado, TIPOS, TIPOS_META, type Pauta, type StatusPauta, type TipoPauta } from "@/lib/ritmo/regras";
import { quando, ritmoApi, type Dados } from "./api";
import type { PecaNova } from "./TorreView";
import { Avisos } from "./Avisos";
import { Ideias, pedidoNoClaude } from "./Ideias";
import { EditorPauta } from "./EditorPauta";
import { Teleprompter } from "./Teleprompter";
import "./ritmo.css";

const TorreView = dynamic(() => import("./TorreView").then((m) => m.TorreView), { ssr: false, loading: () => <div className="grid min-h-[40vh] place-items-center"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div> });
const TrofeusView = dynamic(() => import("./TrofeusView").then((m) => m.TrofeusView), { ssr: false, loading: () => <div className="grid min-h-[40vh] place-items-center"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div> });
const SemanaView = dynamic(() => import("./SemanaView").then((m) => m.SemanaView), { ssr: false, loading: () => <div className="grid min-h-[40vh] place-items-center"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div> });
const NumerosView = dynamic(() => import("./NumerosView").then((m) => m.NumerosView), { ssr: false, loading: () => <div className="grid min-h-[40vh] place-items-center"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div> });

const MOTIVOS = ["Não é meu assunto", "Eu não falo assim", "Já falei disso", "Não confio na fonte"];
const ICONE = { reel: Play, carrossel: GalleryHorizontalEnd, stories: CircleDashed } as const;
const aberta = (p: Pauta) => p.status === "pronta" || p.status === "gravada";

function Semana({ contagem, ideias, onIdeias }: { contagem: Dados["contagem"]; ideias: number; onIdeias: () => void }) {
  return (
    <section className="rt-cartao rt-semana" aria-label="Sua semana">
      <b>Esta semana</b>
      {TIPOS_META.map((t) => (
        <span key={t} className="rt-suave">
          <span className="rt-pontos" aria-hidden>{Array.from({ length: META[t] }, (_, i) => <i key={i} className={i < contagem[t] ? "on" : ""} />)}</span>
          {contagem[t]} de {META[t]} {META[t] === 1 ? TIPOS[t].um : TIPOS[t].varios}
        </span>
      ))}
      {ideias > 0 && <button type="button" className="rt-novas" onClick={onIdeias}><Lightbulb size={16} />{ideias === 1 ? "1 ideia nova" : `${ideias} ideias novas`}</button>}
    </section>
  );
}

export function Ritmo() {
  const semMovimento = useReducedMotion();
  const router = useRouter();
  const params = useSearchParams();
  const [dados, setDados] = useState<Dados | null>(null);
  const [falha, setFalha] = useState(false);
  const [escolhida, setEscolhida] = useState<string | null>(null);
  const [lendo, setLendo] = useState(false);
  const [gravando, setGravando] = useState<Pauta | null>(null);
  const [editor, setEditor] = useState<{ pauta: Pauta | null } | null>(null);
  const [avisos, setAvisos] = useState(false);
  const [tela, setTela] = useState<"pautas" | "torre" | "semana" | "numeros" | "trofeus">(() => { const t = params.get("tela"); return t === "torre" || t === "semana" || t === "numeros" || t === "trofeus" ? t : "pautas"; });
  const [apagar, setApagar] = useState<Pauta | null>(null);
  const [descartando, setDescartando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [pecaNova, setPecaNova] = useState<PecaNova | null>(null);

  const carregar = useCallback(async () => {
    try { setDados(await ritmoApi<Dados>()); setFalha(false); }
    catch (e) { setFalha(true); toast.error(e instanceof Error ? e.message : "Não foi possível carregar"); }
  }, []);
  useEffect(() => {
    void carregar();
    const volta = () => { if (document.visibilityState === "visible") void carregar(); };
    document.addEventListener("visibilitychange", volta);
    return () => document.removeEventListener("visibilitychange", volta);
  }, [carregar]);

  // Toque no aviso: abre a pauta certa e, no reel, já o teleprompter.
  const pedida = params.get("pauta"), gravar = params.get("gravar") === "1";
  useEffect(() => {
    if (!dados || !pedida) return;
    const p = dados.pautas.find((x) => x.id === pedida);
    router.replace("/ritmo", { scroll: false });
    if (!p) { toast.error("Essa pauta não existe mais"); return; }
    setEscolhida(p.id);
    if (gravar && p.tipo === "reel" && p.status === "pronta") setGravando(p);
  }, [dados, pedida, gravar, router]);

  const pautas = useMemo(() => dados?.pautas ?? [], [dados]);
  const fila = useMemo(() => pautas.filter(aberta), [pautas]);
  // Em destaque: o que já está gravado e vence hoje; senão, a próxima para gravar.
  const destaque = useMemo(() => fila.find((x) => x.status === "gravada" && x.publicar_em && diaDe(x.publicar_em) <= diaDe(new Date())) ?? fila.find((x) => x.status === "pronta") ?? fila[0] ?? null, [fila]);
  const ideias = useMemo(() => pautas.filter((x) => x.status === "sugerida"), [pautas]);
  const passadas = useMemo(() => pautas.filter((p) => p.status === "publicada" || p.status === "descartada").sort((a, b) => (b.publicada_em ?? "").localeCompare(a.publicada_em ?? "")), [pautas]);

  const trocar = (nova: Pauta) => setDados((d) => d && { ...d, pautas: d.pautas.some((x) => x.id === nova.id) ? d.pautas.map((x) => (x.id === nova.id ? nova : x)) : [...d.pautas, nova] });

  async function mudar(alvo: Pauta, corpo: Record<string, unknown>, aviso?: string) {
    setOcupado(true);
    try {
      trocar((await ritmoApi<{ pauta: Pauta }>(`/pautas/${alvo.id}`, "PATCH", corpo)).pauta);
      if (aviso) toast.success(aviso);
      if ("status" in corpo) void carregar();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar"); }
    finally { setOcupado(false); }
  }
  const status = (alvo: Pauta, para: StatusPauta, aviso: string) => mudar(alvo, { status: para }, aviso);
  /** "Adiantar entrega": solta as 8 de reserva; sem reserva, abre o pedido pronto no Claude. */
  async function adiantar() {
    if (ocupado) return;
    setOcupado(true);
    try {
      const r = await ritmoApi<{ quantidade: number }>("/rodadas/adiantar", "POST");
      if (r.quantidade > 0) { toast.success(`${r.quantidade} ideias de reserva a caminho`); void carregar(); }
      else { toast("Sem reserva nesta semana. Abrindo o pedido no Claude."); window.open(pedidoNoClaude(""), "_blank", "noopener"); }
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível adiantar"); }
    finally { setOcupado(false); }
  }
  /** Peça no ar, de qualquer aba: fecha a carta, vai pra Torre e a grua encaixa o andar. */
  async function postou(alvo: Pauta) {
    setOcupado(true);
    try {
      trocar((await ritmoApi<{ pauta: Pauta }>(`/pautas/${alvo.id}`, "PATCH", { status: "publicada" })).pauta);
      toast.success("Mais uma no ar");
      setEscolhida(null); setLendo(false);
      setPecaNova({ tipo: alvo.tipo, vez: Date.now() });
      setTela("torre");
      void carregar();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar"); }
    finally { setOcupado(false); }
  }

  /** Usar ou descartar uma ideia já mostra a próxima, para escolher de uma vez. */
  async function decidir(alvo: Pauta, corpo: Record<string, unknown>) {
    const i = ideias.findIndex((x) => x.id === alvo.id), proxima = ideias[i + 1] ?? ideias[i - 1] ?? null;
    setOcupado(true);
    try {
      const { pauta: nova } = await ritmoApi<{ pauta: Pauta }>(`/pautas/${alvo.id}`, "PATCH", corpo);
      trocar(nova);
      toast.success(nova.status === "pronta" ? `Na fila. Postar ${quando(nova.publicar_em).toLowerCase()}` : "Descartada");
      setDescartando(false); setLendo(false); setEscolhida(proxima?.id ?? null);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar"); }
    finally { setOcupado(false); }
  }

  async function copiar(alvo: Pauta) {
    try { await navigator.clipboard.writeText(textoFalado(alvo)); toast.success("Texto copiado"); }
    catch { setLendo(true); toast.error("Não deu para copiar. O texto está aberto na tela."); }
  }
  async function excluir() {
    if (!apagar) return;
    setOcupado(true);
    try {
      await ritmoApi(`/pautas/${apagar.id}`, "DELETE");
      setDados((d) => d && { ...d, pautas: d.pautas.filter((x) => x.id !== apagar.id) });
      setApagar(null); setEscolhida(null);
      toast.success("Pauta apagada");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível apagar"); }
    finally { setOcupado(false); }
  }
  const escolher = (id: string) => {
    setEscolhida(id); setLendo(false); setDescartando(false);
  };

  const corpo = (q: Pauta) => (
    <div className="rt-pauta-corpo">
      <p className="rt-suave text-sm"><b className="font-semibold" style={{ color: "var(--rt-elo)" }}>{TIPOS[q.tipo].nome}{q.segundos ? `, ${q.segundos} segundos` : ""}</b><span className="ml-3">{q.status === "publicada" ? `Postado ${quando(q.publicada_em).toLowerCase()}` : q.status === "descartada" ? "Descartada" : q.status === "sugerida" ? "Ideia nova" : q.publicar_em ? `Postar ${quando(q.publicar_em).toLowerCase()}` : "Sem data"}</span></p>
      <h2>{aberturaDe(q) || q.titulo}</h2>
      {q.porque && <p className="rt-suave max-w-[58ch]">{q.porque}</p>}
      <div className="rt-acoes">
        {q.status === "sugerida" && <button type="button" className="rt-b p" disabled={ocupado} onClick={() => void decidir(q, { status: "pronta" })}><Check size={16} />Usar esta</button>}
        {q.status === "pronta" && (q.tipo === "reel"
          ? <button type="button" className="rt-b p" onClick={() => setGravando(q)}><Play size={16} />Gravar agora</button>
          : <button type="button" className="rt-b p" onClick={() => void copiar(q)}>Copiar texto</button>)}
        {q.status === "gravada" && <button type="button" className="rt-b p" disabled={ocupado} onClick={() => void postou(q)}><Check size={16} />Já postei</button>}
        {q.status === "descartada" && <button type="button" className="rt-b p" disabled={ocupado} onClick={() => void status(q, "pronta", "Pauta de volta na fila")}>Voltar para a fila</button>}
        {q.status === "publicada" && q.ig_permalink && <a className="rt-b p" href={q.ig_permalink} target="_blank" rel="noopener noreferrer">Ver no Instagram</a>}
        <button type="button" className="rt-b" aria-expanded={lendo} onClick={() => setLendo((v) => !v)}>{lendo ? "Fechar texto" : q.tipo === "reel" ? "Ler roteiro" : "Ler texto"}</button>
        {(q.status === "pronta" || q.status === "sugerida") && q.aberturas.length > 1 && <button type="button" className="rt-b" disabled={ocupado} onClick={() => void mudar(q, { abertura: (q.abertura + 1) % q.aberturas.length })}>Trocar abertura</button>}
      </div>
      <div className="rt-extras">
        {q.status === "pronta" && <button type="button" disabled={ocupado} onClick={() => void status(q, "gravada", q.publicar_em ? "Boa. Aviso você na hora de postar." : "Boa. Falta postar.")}>{q.tipo === "reel" ? "Já gravei" : "Já está pronto"}</button>}
        {q.status === "gravada" && q.tipo === "reel" && <button type="button" onClick={() => setGravando(q)}>Gravar de novo</button>}
        {q.status === "publicada" && <button type="button" disabled={ocupado} onClick={() => void status(q, "gravada", "Desfeito")}>{q.ig_media_id ? "Não foi esse post" : "Desfazer"}</button>}
        <button type="button" onClick={() => setEditor({ pauta: q })}>{aberta(q) && !q.publicar_em ? "Marcar o dia" : "Editar"}</button>
        {aberta(q) && <button type="button" disabled={ocupado} onClick={() => { void status(q, "descartada", "Pauta descartada"); setEscolhida(null); }}>Descartar</button>}
        {q.status === "sugerida" && <button type="button" aria-expanded={descartando} onClick={() => setDescartando((v) => !v)}>Descartar</button>}
        {q.status === "descartada" && <button type="button" onClick={() => setApagar(q)}>Apagar</button>}
      </div>
      {q.status === "sugerida" && descartando && <div className="rt-motivos"><p className="rt-suave">Por quê? Os agentes usam isso na próxima rodada.</p><div>{MOTIVOS.map((m) => <button key={m} type="button" className="rt-b" disabled={ocupado} onClick={() => void decidir(q, { status: "descartada", motivo: m })}>{m}</button>)}<button type="button" className="rt-b" disabled={ocupado} onClick={() => void decidir(q, { status: "descartada" })}>Só descartar</button></div></div>}
      {lendo && <><div className="rt-roteiro">{textoFalado(q)}</div>
        {(q.observacao || q.fontes.length > 0) && <div className="rt-notas mt-6">
          {q.observacao && <p><b>Antes de gravar</b>{q.observacao}</p>}
          {q.fontes.length > 0 && <div><b>Fonte</b>{q.fontes.map((f) => <a key={f.url} className="rt-link block break-words" href={f.url} target="_blank" rel="noopener noreferrer">{f.nome}</a>)}</div>}
        </div>}</>}
    </div>
  );

  const pAberta = pautas.find((x) => x.id === escolhida) ?? null;
  useEffect(() => {
    if (!escolhida) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setEscolhida(null); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [escolhida]);

  const carta = (x: Pauta, i: number) => {
    const Icone = x.status === "publicada" ? Check : ICONE[x.tipo];
    const detalhe = x.status === "publicada" ? `Postado ${quando(x.publicada_em).toLowerCase()}` : x.status === "descartada" ? "Descartada" : x.status === "sugerida" ? "Toque pra abrir" : `${x.status === "gravada" ? "Pronto, " : ""}${quando(x.publicar_em).toLowerCase()}`;
    return (
      <motion.button key={x.id} type="button" aria-haspopup="dialog"
        layoutId={semMovimento ? undefined : `pauta-${x.id}`}
        className={`rt-cartao rt-carta ${x.tipo}${x.status === "publicada" || x.status === "descartada" ? " fria" : ""}`}
        initial={semMovimento ? false : { opacity: 0, y: 20, rotate: i % 2 ? 1.6 : -1.6 }}
        animate={{ opacity: 1, y: 0, rotate: 0 }}
        transition={{ delay: Math.min(i * 0.05, 0.45), type: "spring", stiffness: 380, damping: 30 }}
        whileHover={semMovimento ? undefined : { y: -7, rotate: i % 2 ? 0.9 : -0.9, scale: 1.02 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => escolher(x.id)}>
        <span className="rt-carta-capa"><Icone size={16} /><b>{TIPOS[x.tipo].nome}</b>{x.segundos ? <small>{x.segundos}s</small> : null}</span>
        <b className="rt-carta-t">{x.titulo}</b>
        {x.porque && <small className="rt-carta-p">{x.porque}</small>}
        <span className="rt-carta-pe">{detalhe}</span>
      </motion.button>
    );
  };

  const cabecalho = <Header title="Obra Digital" subtitle="Cada post é um tijolo da torre" actions={<div className="rt-cores flex gap-2"><button type="button" className="rt-b" onClick={() => setAvisos(true)} disabled={!dados} aria-label="Avisos no celular"><Bell size={17} /><span className={dados && !dados.config.ativo ? "" : "max-sm:hidden"}>{dados && !dados.config.ativo ? "Ligar avisos" : "Avisos"}</span></button><button type="button" className="rt-b" onClick={() => setEditor({ pauta: null })} disabled={!dados} aria-label="Nova pauta"><Plus size={17} /><span className="max-sm:hidden">Nova pauta</span></button></div>} />;

  const abas = (
    <div className="rt-cores px-4 pb-1 sm:px-6">
      <div role="tablist" aria-label="Telas da Obra Digital" className="inline-flex items-center gap-1 rounded-full p-1" style={{ background: "var(--glass-bg)", boxShadow: "inset 0 0 0 1px var(--glass-border)" }}>
        {([["pautas", "Pautas", Clapperboard], ["torre", "Torre", Building2], ["semana", "Semana", CalendarRange], ["numeros", "Números", BarChart3], ["trofeus", "Troféus", Trophy]] as const).map(([k, nome, Icone]) => {
          const ativa = tela === k;
          return (
            <button key={k} type="button" role="tab" aria-selected={ativa} onClick={() => setTela(k)}
              className={`relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-200 sm:px-4 ${ativa ? "" : "hover:text-[var(--text-title)]"}`}
              style={{ color: ativa ? "var(--text-title)" : "var(--muted-foreground)" }}>
              {ativa && <motion.span layoutId="rt-aba-ativa" aria-hidden="true" className="lc-selecao absolute inset-0 rounded-full" transition={semMovimento ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36, mass: 0.9 }} />}
              <Icone size={16} className="relative" style={ativa ? { color: "var(--rt-elo)" } : undefined} />
              <span className="relative">{nome}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  if (!dados) return <>{cabecalho}<div className="rt min-h-[50vh] place-items-center">{falha ? <button type="button" className="rt-b" onClick={() => void carregar()}>Tentar de novo</button> : <Loader2 className="animate-spin text-[var(--muted-foreground)]" />}</div></>;

  return (
    <>
      {cabecalho}
      {abas}
      <div className="rt">
        {tela === "torre" && <TorreView dados={dados} destaque={destaque} pecaNova={pecaNova} onAbrirIdeia={(id) => escolher(id)} onAdiantar={() => void adiantar()} onAbrirPauta={() => { setTela("pautas"); if (destaque) escolher(destaque.id); }} onGravar={() => { if (destaque && destaque.tipo === "reel" && (destaque.status === "pronta" || destaque.status === "gravada")) setGravando(destaque); else { setTela("pautas"); if (destaque) escolher(destaque.id); } }} />}
        {tela === "semana" && <SemanaView onVerPautas={() => { setTela("pautas"); if (destaque) escolher(destaque.id); }} />}
        {tela === "numeros" && <NumerosView />}
        {tela === "trofeus" && <TrofeusView />}
        {tela === "pautas" && <>
        <Semana contagem={dados.contagem} ideias={ideias.length} onIdeias={() => setTela("torre")} />
        <div className="rt-lista">
          {ideias.length === 0 && fila.length === 0 && <section className="rt-cartao rt-foco"><h2>Nenhuma pauta na fila</h2><p className="rt-suave">Escreva a primeira e marque o dia, ou espere a rodada dos agentes. O aviso chega no seu celular.</p><div className="rt-acoes"><button type="button" className="rt-b p" onClick={() => setEditor({ pauta: null })}>Criar pauta</button></div></section>}
          {ideias.length > 0 && <section className="rt-cartao rt-foco rt-chamada" aria-label="Ideias novas"><Package size={28} aria-hidden /><div><h2>{ideias.length === 1 ? "1 caixote no canteiro" : `${ideias.length} caixotes no canteiro`}</h2><p className="rt-suave">{dados.rodada?.entregue_em ? `A rodada chegou ${quando(dados.rodada.entregue_em).toLowerCase()}. ` : ""}Abra os caixotes na Torre: cada um é uma ideia pra usar ou descartar.</p></div><div className="rt-acoes"><button type="button" className="rt-b p" onClick={() => setTela("torre")}>Abrir o canteiro</button></div></section>}
          {fila.length > 0 && <section className="rt-grupo" aria-label="Na fila"><h3>Na fila</h3><div className="rt-mesa">{fila.map(carta)}</div></section>}
          {passadas.length > 0 && <details className="rt-grupo"><summary className="cursor-pointer text-base font-semibold text-[var(--text-title)]">Postadas e descartadas ({passadas.length})</summary><div className="rt-mesa mini mt-3">{passadas.slice(0, 40).map(carta)}</div></details>}
          <Ideias rodada={dados.rodada} ligadas={dados.config.ideias} onMudou={(parte) => setDados((d) => d && { ...d, ...parte, config: { ...d.config, ...(parte.config ?? {}) } })} />
        </div>
        </>}
        <AnimatePresence>
          {pAberta && (
            <motion.div className="rt-sobre" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={() => setEscolhida(null)}>
              <motion.section role="dialog" aria-modal="true" aria-label={pAberta.titulo}
                layoutId={semMovimento ? undefined : `pauta-${pAberta.id}`}
                className={`rt-cartao rt-carta-aberta ${pAberta.tipo}`}
                transition={semMovimento ? { duration: 0 } : { type: "spring", stiffness: 320, damping: 32 }}
                onClick={(e) => e.stopPropagation()}>
                <button type="button" className="rt-b rt-fechar" onClick={() => setEscolhida(null)} aria-label="Fechar"><X size={16} /></button>
                {corpo(pAberta)}
              </motion.section>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {gravando && <Teleprompter titulo={gravando.titulo} texto={textoFalado(gravando)} onFechar={() => setGravando(null)} onGravei={gravando.status === "pronta" ? () => { void status(gravando, "gravada", gravando.publicar_em ? "Boa. Aviso você na hora de postar." : "Boa. Falta postar."); setGravando(null); setLendo(false); } : undefined} />}
      {editor && <EditorPauta pauta={editor.pauta} onFechar={() => setEditor(null)} onSalvou={(nova) => { trocar(nova); setEscolhida(nova.id); setLendo(false); setEditor(null); void carregar(); }} />}
      {avisos && <Avisos config={dados.config} contas={dados.contas} exemplo={fila.find((x) => x.status === "pronta") ?? null} onFechar={() => setAvisos(false)} onMudou={(config) => setDados((d) => d && { ...d, config })} />}
      <ConfirmActionModal open={Boolean(apagar)} title="Apagar esta pauta?" description="O roteiro some de vez." confirmLabel="Apagar" loading={ocupado} onCancel={() => setApagar(null)} onConfirm={excluir} />
    </>
  );
}
