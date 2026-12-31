"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BarChart3, Bell, Building2, CalendarClock, CalendarRange, Check, ChevronLeft, ChevronRight, Clapperboard, Loader2, Package, PencilLine, Play, Plus, Copy, RotateCcw, ScrollText, Search, Trash2, Trophy, Truck, Undo2, X } from "lucide-react";
import { toast } from "sonner";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { aberturaDe, diaDe, legendaDe, META_POSTS, postsDa, textoFalado, TIPOS, TIPOS_META, type Pauta, type StatusPauta } from "@/lib/ritmo/regras";
import { quando, ritmoApi, type Dados } from "./api";
import type { PecaNova } from "./TorreView";
import { Kanban, podeMover, type MetricasPorLink } from "./Kanban";
import type { PostNumeros } from "./SemanaView";
import { Avisos } from "./Avisos";
import { Ideias } from "./Ideias";
import { EditorPauta } from "./EditorPauta";
import { QuandoPostar } from "./QuandoPostar";
import { AgendarNoInstagram } from "./AgendarNoInstagram";
import { InstagramObra } from "./InstagramObra";
import { InstagramGlyph } from "@/components/marketing/InstagramReports";
import { Teleprompter } from "./Teleprompter";
import { TeleprompterAba } from "./TeleprompterPalco";
import { useCurrentMember } from "@/context/CurrentMemberContext";
import { isAdministrativeMember } from "@/lib/user-access";
import { useGideonContexto } from "@/store/gideon-contexto";
import "./ritmo.css";

const TorreView = dynamic(() => import("./TorreView").then((m) => m.TorreView), { ssr: false, loading: () => <div className="grid min-h-[40vh] place-items-center"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div> });
const TrofeusView = dynamic(() => import("./TrofeusView").then((m) => m.TrofeusView), { ssr: false, loading: () => <div className="grid min-h-[40vh] place-items-center"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div> });
const SemanaView = dynamic(() => import("./SemanaView").then((m) => m.SemanaView), { ssr: false, loading: () => <div className="grid min-h-[40vh] place-items-center"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div> });
const PranchetaView = dynamic(() => import("./PranchetaView").then((m) => m.PranchetaView), { ssr: false, loading: () => <div className="grid min-h-[40vh] place-items-center"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div> });
const NumerosView = dynamic(() => import("./NumerosView").then((m) => m.NumerosView), { ssr: false, loading: () => <div className="grid min-h-[40vh] place-items-center"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div> });

const MOTIVOS = ["Não é meu assunto", "Eu não falo assim", "Já falei disso", "Não confio na fonte"];
const aberta = (p: Pauta) => p.status === "pronta" || p.status === "gravada";

/** A faixa da semana no topo das Pautas: anel de progresso, as 3 peças e os atalhos do canteiro. */
function Faixa({ contagem, ideias, rodada, reserva, onCanteiro, onAdiantar, onProgramar, ocupado }: { contagem: Dados["contagem"]; ideias: number; rodada: Dados["rodada"]; reserva: number; onCanteiro: () => void; onAdiantar: () => void; onProgramar: () => void; ocupado: boolean }) {
  const total = postsDa(contagem), feitas = Math.min(META_POSTS, total), bateu = feitas >= META_POSTS, falta = META_POSTS - feitas;
  const formatos = [[contagem.reel, "reel", "reels"], [contagem.carrossel, "carrossel", "carrosséis"], [contagem.foto, "estático", "estáticos"]].filter(([n]) => (n as number) > 0).map(([n, um, varios]) => `${n} ${n === 1 ? um : varios}`);
  const C = 2 * Math.PI * 27;
  return (
    <section className={`rt-cartao rt-faixa${bateu ? " bateu" : ""}`} aria-label="Sua semana">
      <div className="rt-anel" aria-hidden><svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" opacity=".12" strokeWidth="6" /><circle cx="32" cy="32" r="27" fill="none" stroke={bateu ? "#34c477" : "var(--rt-elo)"} strokeWidth="6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - feitas / 3)} /></svg><b>{feitas}/3</b></div>
      <div className="min-w-0">
        <b className="rt-faixa-t">{bateu ? `Semana fechada: ${total} posts no ar` : `${falta === 1 ? "Falta 1 post" : `Faltam ${falta} posts`} até domingo`}</b>
        <small className="rt-suave">{ideias > 0 ? `${ideias} ${ideias === 1 ? "ideia" : "ideias"} no canteiro${rodada?.entregue_em ? ` · rodada de ${quando(rodada.entregue_em).toLowerCase()}` : ""}` : "Canteiro vazio · próxima rodada segunda, 6h45"}</small>
        <span className="rt-pontos" aria-label={`${total} posts no ar`}><i className={feitas >= 1 ? "on" : ""} /><i className={feitas >= 2 ? "on" : ""} /><i className={feitas >= 3 ? "on" : ""} /><em>{formatos.length ? `no ar: ${formatos.join(", ")}` : "3 posts de qualquer formato"}</em></span>
      </div>
      <div className="rt-faixa-acoes">
        <button type="button" className="rt-b p s" onClick={onProgramar}><InstagramGlyph size={15} />Programar post</button>
        <button type="button" className="rt-b s" onClick={onCanteiro}><Package size={15} />{ideias > 0 ? "Ver no canteiro" : "Ver a Torre"}</button>
        {ideias === 0 && <button type="button" className="rt-b s" disabled={ocupado || reserva === 0} title={reserva === 0 ? "A reserva chega com a rodada de segunda" : undefined} onClick={onAdiantar}><Truck size={15} />{reserva > 0 ? `Adiantar entrega (${reserva} na reserva)` : "Sem reserva até segunda"}</button>}
      </div>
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
  const [marcando, setMarcando] = useState<false | "data" | "programar">(false);
  const [gravando, setGravando] = useState<Pauta | null>(null);
  const [editor, setEditor] = useState<{ pauta: Pauta | null } | null>(null);
  const [avisos, setAvisos] = useState(false);
  // Membro com a Obra liberada usa a Obra do dono, mas os avisos e a conta do Instagram ficam com o dono.
  const { member, isOwner } = useCurrentMember();
  const podeAvisos = isOwner === null || isAdministrativeMember(member, isOwner === true);
  const [tela, setTela] = useState<"pautas" | "torre" | "prancheta" | "semana" | "numeros" | "trofeus" | "instagram" | "teleprompter">(() => { const t = params.get("tela"); return t === "pautas" || t === "prancheta" || t === "semana" || t === "numeros" || t === "trofeus" || t === "instagram" || t === "teleprompter" ? t : "torre"; });
  const [agendando, setAgendando] = useState<Pauta | null>(null);
  const [programando, setProgramando] = useState(false);
  /** Ideia do canteiro que ele quer reescrever na Prancheta. */
  const [escrever, setEscrever] = useState<string | null>(null);
  const [apagar, setApagar] = useState<Pauta | null>(null);
  const [descartando, setDescartando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [pecaNova, setPecaNova] = useState<PecaNova | null>(null);
  const [posts, setPosts] = useState<PostNumeros[]>([]);
  const [busca, setBusca] = useState("");
  const [tipoF, setTipoF] = useState<"todos" | "reel" | "carrossel" | "frase">("todos");
  /** Direção da última troca pelas setas da carta (-1, 0 ou 1): a carta entra deslizando desse lado. */
  const [dir, setDir] = useState(0);

  const carregar = useCallback(async () => {
    try { setDados(await ritmoApi<Dados>()); setFalha(false); }
    catch (e) { setFalha(true); toast.error(e instanceof Error ? e.message : "Não foi possível carregar"); }
    // Os números do Instagram alimentam as cartas no ar e a aba Semana; se falhar, só ficam sem métrica.
    try { setPosts((await ritmoApi<{ posts: PostNumeros[] }>("/numeros")).posts ?? []); } catch { /* sem métricas */ }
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
    router.replace("/ritmo?tela=pautas", { scroll: false });
    if (!p) { toast.error("Essa pauta não existe mais"); return; }
    setEscolhida(p.id);
    if (gravar && p.tipo === "reel" && p.status === "pronta") setGravando(p);
  }, [dados, pedida, gravar, router]);

  // O Gideon lê os números daqui e ajuda a decidir. No teleprompter e gravando, ele não se oferece.
  useGideonContexto(dados && tela !== "teleprompter" && !gravando ? { tela: "obra", nome: "Obra Digital", dias: 28 } : null);

  const pautas = useMemo(() => dados?.pautas ?? [], [dados]);
  const fila = useMemo(() => pautas.filter(aberta), [pautas]);
  /** A frase fica fora da meta: a missão e a gravação olham só reels e carrosséis. */
  const filaMeta = useMemo(() => fila.filter((x) => TIPOS_META.includes(x.tipo)), [fila]);
  /** Reels da fila como roteiros do teleprompter, na ordem de postar. */
  const roteirosDaFila = useMemo(() => fila.filter((x) => x.tipo === "reel")
    .sort((a, b) => (a.publicar_em ? Date.parse(a.publicar_em) : Infinity) - (b.publicar_em ? Date.parse(b.publicar_em) : Infinity))
    .map((x) => ({ id: x.id, titulo: x.titulo, texto: textoFalado(x), pautaId: x.id, sub: `${x.segundos ? `${x.segundos} s · ` : ""}${x.status === "gravada" ? "gravada" : "na fila"}${x.publicar_em ? ` · ${quando(x.publicar_em).toLowerCase()}` : ""}` })), [fila]);
  const metricas = useMemo<MetricasPorLink>(() => Object.fromEntries(posts.filter((p) => p.link).map((p) => [p.link as string, { curtidas: p.curtidas, comentarios: p.comentarios, views: p.views }])), [posts]);
  // Em destaque: o que já está gravado e vence hoje; senão, a próxima para gravar.
  const destaque = useMemo(() => { const fila = filaMeta; return fila.find((x) => x.status === "gravada" && x.publicar_em && diaDe(x.publicar_em) <= diaDe(new Date())) ?? fila.find((x) => x.status === "pronta") ?? fila[0] ?? null; }, [filaMeta]);
  const ideias = useMemo(() => pautas.filter((x) => x.status === "sugerida"), [pautas]);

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
      else toast("Sem reserva ainda. A rodada de segunda, 6h45, chega com 8 na mesa e 8 de reserva.");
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

  /** Arrastar ou apertar o botão da carta no Kanban: cada salto chama a regra certa. */
  function mover(p: Pauta, para: StatusPauta) {
    if (ocupado || !podeMover(p.status, para)) return;
    if (para === "publicada") { void postou(p); return; }
    if (para === "descartada" && p.status === "sugerida") { setEscolhida(p.id); setLendo(false); setDescartando(true); return; }
    if (para === "pronta" && p.status === "sugerida") { void status(p, "pronta", "Na fila. Marque o dia na carta."); return; }
    const aviso = para === "gravada" ? (p.status === "publicada" ? "Desfeito" : p.publicar_em ? "Boa. Aviso você na hora de postar." : "Boa. Falta postar.") : para === "pronta" ? "De volta na fila" : "Pauta descartada";
    void status(p, para, aviso);
  }

  /** Usar ou descartar uma ideia já mostra a próxima, para escolher de uma vez. */
  async function decidir(alvo: Pauta, corpo: Record<string, unknown>) {
    const i = ideias.findIndex((x) => x.id === alvo.id), proxima = ideias[i + 1] ?? ideias[i - 1] ?? null;
    setOcupado(true);
    try {
      const { pauta: nova } = await ritmoApi<{ pauta: Pauta }>(`/pautas/${alvo.id}`, "PATCH", corpo);
      trocar(nova);
      toast.success(nova.status === "pronta" ? `Na fila. Postar ${quando(nova.publicar_em).toLowerCase()}` : "Descartada");
      setDescartando(false); setLendo(false); setMarcando(false); setDir(1); setEscolhida(proxima?.id ?? null);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar"); }
    finally { setOcupado(false); }
  }

  async function copiar(alvo: Pauta) {
    try { await navigator.clipboard.writeText(textoFalado(alvo)); toast.success(alvo.tipo === "reel" ? "Roteiro copiado" : alvo.tipo === "carrossel" ? "Texto dos slides copiado" : "Texto copiado"); }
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
  const escolher = (id: string, data: false | "data" | "programar" = false) => {
    setEscolhida(id); setLendo(false); setDescartando(false); setDir(0); setMarcando(data);
  };
  const dataTexto = (q: Pauta) => (q.status === "publicada" ? `Postado ${quando(q.publicada_em).toLowerCase()}` : q.status === "descartada" ? "Descartada" : q.status === "sugerida" && !q.publicar_em ? "Ideia nova" : q.publicar_em ? `${q.programada ? "Programada pra" : "Postar"} ${quando(q.publicar_em).toLowerCase()}` : "Sem data");

  const corpo = (q: Pauta) => (
    <div className="rt-pauta-corpo">
      <div className="rt-carta-topo">
        <b className="rt-carta-tipo">{TIPOS[q.tipo].nome}{q.segundos ? `, ${q.segundos} segundos` : ""}</b>
        {aberta(q) && q.status !== "sugerida"
          ? <QuandoPostar key={q.id} pauta={q} texto={dataTexto(q)} aberta={Boolean(marcando)} programar={marcando === "programar"} ocupado={ocupado} onAbrir={() => setMarcando("data")} onFechar={() => setMarcando(false)} onSalvar={(campos, aviso) => { void mudar(q, campos, aviso).then(() => { setMarcando(false); void carregar(); }); }} />
          : <span className="rt-suave text-sm">{dataTexto(q)}</span>}
      </div>
      {q.tipo === "frase" ? <blockquote className="rt-caderno"><p>{aberturaDe(q) || q.titulo}</p></blockquote> : <h2>{aberturaDe(q) || q.titulo}</h2>}
      {q.porque && <p className="rt-suave max-w-[58ch]">{q.porque}</p>}
      {q.tipo !== "frase" && q.tipo !== "stories" && <Legenda pauta={q} />}
      <div className="rt-acoes">
        {q.status === "sugerida" && <button type="button" className="rt-b p" disabled={ocupado} onClick={() => void decidir(q, { status: "pronta" })}><Check size={16} />Usar esta</button>}
        {(q.status === "sugerida" || q.status === "pronta") && q.tipo !== "stories" && <button type="button" className="rt-b" onClick={() => { setEscolhida(null); setEscrever(q.id); setTela("prancheta"); }}><PencilLine size={16} />Escrever do meu jeito</button>}
        {q.status === "pronta" && (q.tipo === "reel"
          ? <button type="button" className="rt-b p" onClick={() => setGravando(q)}><Play size={16} />Gravar agora</button>
          : <button type="button" className="rt-b p" onClick={() => void copiar(q)}>{q.tipo === "frase" ? "Copiar frase e legenda" : "Copiar texto"}</button>)}
        {(q.status === "gravada" || q.status === "pronta") && q.tipo !== "stories" && !q.programada && <button type="button" className="rt-b" onClick={() => setAgendando(q)}><InstagramGlyph size={16} />Agendar no Instagram</button>}
        {q.status === "gravada" && <button type="button" className="rt-b p" disabled={ocupado} onClick={() => void postou(q)}><Check size={16} />Já postei</button>}
        {q.status === "descartada" && <button type="button" className="rt-b p" disabled={ocupado} onClick={() => void status(q, "pronta", "Pauta de volta na fila")}>Voltar para a fila</button>}
        {q.status === "publicada" && q.ig_permalink && <a className="rt-b p" href={q.ig_permalink} target="_blank" rel="noopener noreferrer">Ver no Instagram</a>}
        <button type="button" className="rt-b" aria-expanded={lendo} onClick={() => setLendo((v) => !v)}>{lendo ? (q.tipo === "frase" ? "Fechar legenda" : "Fechar texto") : q.tipo === "reel" ? "Ler roteiro" : q.tipo === "frase" ? "Ler legenda" : "Ler texto"}</button>
        {(q.status === "pronta" || q.status === "sugerida") && q.aberturas.length > 1 && <button type="button" className="rt-b" disabled={ocupado} onClick={() => void mudar(q, { abertura: (q.abertura + 1) % q.aberturas.length })}>{q.tipo === "frase" ? `Trocar frase (${(q.abertura % q.aberturas.length) + 1} de ${q.aberturas.length})` : "Trocar abertura"}</button>}
      </div>
      <div className="rt-extras">
        {q.status === "pronta" && <button type="button" disabled={ocupado} onClick={() => void status(q, "gravada", q.publicar_em ? "Boa. Aviso você na hora de postar." : "Boa. Falta postar.")}><Check size={15} />{q.tipo === "reel" ? "Já gravei" : q.tipo === "frase" ? "Já fotografei" : "Já está pronto"}</button>}
        {q.status === "gravada" && q.tipo === "reel" && <button type="button" onClick={() => setGravando(q)}><RotateCcw size={15} />Gravar de novo</button>}
        {q.status === "publicada" && <button type="button" disabled={ocupado} onClick={() => void status(q, "gravada", "Desfeito")}><Undo2 size={15} />{q.ig_media_id ? "Não foi esse post" : "Desfazer"}</button>}
        <button type="button" onClick={() => setEditor({ pauta: q })}><PencilLine size={15} />Editar</button>
        {aberta(q) && <button type="button" className="perigo" disabled={ocupado} onClick={() => { void status(q, "descartada", "Pauta descartada"); setEscolhida(null); }}><Trash2 size={15} />Descartar</button>}
        {q.status === "sugerida" && <button type="button" className="perigo" aria-expanded={descartando} onClick={() => setDescartando((v) => !v)}><Trash2 size={15} />Descartar</button>}
        {q.status === "descartada" && <button type="button" className="perigo" onClick={() => setApagar(q)}><Trash2 size={15} />Apagar</button>}
      </div>
      {q.status === "sugerida" && descartando && <div className="rt-motivos"><p className="rt-suave">Por quê? Os agentes usam isso na próxima rodada.</p><div>{MOTIVOS.map((m) => <button key={m} type="button" className="rt-b" disabled={ocupado} onClick={() => void decidir(q, { status: "descartada", motivo: m })}>{m}</button>)}<button type="button" className="rt-b" disabled={ocupado} onClick={() => void decidir(q, { status: "descartada" })}>Só descartar</button></div></div>}
      {q.inspiracao && <div className="rt-insp"><b>Inspirada em</b>{q.inspiracao.link ? <a href={q.inspiracao.link} target="_blank" rel="noopener noreferrer">“{q.inspiracao.legenda}”</a> : <span>“{q.inspiracao.legenda}”</span>}{q.inspiracao.motivo && <small>{q.inspiracao.motivo}</small>}</div>}
      {lendo && <><div className="rt-roteiro"><div className="rt-roteiro-cab"><b>{q.tipo === "reel" ? "Roteiro" : q.tipo === "carrossel" ? "Texto dos slides" : q.tipo === "frase" ? "Frase e legenda" : "Texto"}</b><button type="button" className="rt-leg-copiar" onClick={() => void copiar(q)}><Copy size={14} />Copiar</button></div><div className="rt-roteiro-txt">{textoFalado(q)}</div></div>
        {(q.observacao || q.gravacao || q.fontes.length > 0) && <div className="rt-notas mt-6">
          {q.gravacao && <p><b>{q.tipo === "frase" ? "Como fotografar" : "Como gravar"}</b>{q.gravacao}</p>}
          {q.observacao && <p><b>Antes de gravar</b>{q.observacao}</p>}
          {q.fontes.length > 0 && <div><b>Fonte</b>{q.fontes.map((f) => <a key={f.url} className="rt-link block break-words" href={f.url} target="_blank" rel="noopener noreferrer">{f.nome}</a>)}</div>}
        </div>}</>}
    </div>
  );

  const pAberta = pautas.find((x) => x.id === escolhida) ?? null;
  // Setas da carta: as ideias do canteiro (na ordem dos caixotes) ou, fora dele, as pautas da mesma coluna.
  const vizinhas = useMemo(() => (!pAberta ? [] : pAberta.status === "sugerida" ? ideias : pautas.filter((x) => x.status === pAberta.status)), [pAberta, ideias, pautas]);
  const iAberta = pAberta ? vizinhas.findIndex((x) => x.id === pAberta.id) : -1;
  const ir = useCallback((d: 1 | -1) => {
    if (vizinhas.length < 2 || iAberta < 0) return;
    const n = vizinhas[(iAberta + d + vizinhas.length) % vizinhas.length];
    setDir(d); setEscolhida(n.id); setLendo(false); setDescartando(false); setMarcando(false);
  }, [vizinhas, iAberta]);
  useEffect(() => {
    if (!escolhida) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setEscolhida(null);
      const alvo = e.target as HTMLElement | null;
      if (alvo?.closest("input, textarea, select, [contenteditable]")) return;
      if (e.key === "ArrowRight") ir(1);
      if (e.key === "ArrowLeft") ir(-1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [escolhida, ir]);

  const acoesCab = (
    <div className="rt-cores flex gap-2"><button type="button" className="rt-b rt-b-prog" onClick={() => setProgramando(true)} disabled={!dados} aria-label="Programar post" title="Programar post"><InstagramGlyph size={16} /><span className="max-sm:hidden">Programar post</span></button>{podeAvisos && <button type="button" className="rt-b" onClick={() => setAvisos(true)} disabled={!dados} aria-label="Avisos no celular" title="Avisos"><Bell size={17} /><span className={dados && !dados.config.ativo ? "" : "max-sm:hidden"}>{dados && !dados.config.ativo ? "Ligar avisos" : "Avisos"}</span></button>}<button type="button" className="rt-b" onClick={() => setEditor({ pauta: null })} disabled={!dados} aria-label="Nova pauta" title="Nova pauta"><Plus size={17} /><span className="max-sm:hidden">Nova pauta</span></button></div>
  );

  const pill = (
      <div role="tablist" aria-label="Telas da Obra Digital" className="inline-flex items-center gap-1 rounded-full p-1" style={{ background: "var(--glass-bg)", boxShadow: "inset 0 0 0 1px var(--glass-border)" }}>
        {([["torre", "Torre", Building2], ["pautas", "Pautas", Clapperboard], ["prancheta", "Prancheta", PencilLine], ["semana", "Semana", CalendarRange], ["numeros", "Números", BarChart3], ["trofeus", "Troféus", Trophy], ["instagram", "Instagram", InstagramGlyph], ["teleprompter", "Teleprompter", ScrollText]] as const).map(([k, nome, Icone]) => {
          const ativa = tela === k;
          return (
            <button key={k} type="button" role="tab" aria-selected={ativa} title={nome} onClick={() => setTela(k)}
              className={`relative inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-200 sm:px-4 ${ativa ? "" : "hover:text-[var(--text-title)]"}`}
              style={{ color: ativa ? "var(--text-title)" : "var(--muted-foreground)" }}>
              {ativa && <motion.span layoutId="rt-aba-ativa" aria-hidden="true" className="lc-selecao absolute inset-0 rounded-full" transition={semMovimento ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36, mass: 0.9 }} />}
              <Icone size={16} className="relative" style={ativa ? { color: "var(--rt-elo)" } : undefined} />
              <span className="rt-aba-nome relative">{nome}</span>
            </button>
          );
        })}
      </div>
  );
  // Um topo só pra todas as abas, sempre no mesmo lugar: nome do módulo | cápsula de abas · ações.
  // Na Torre (computador) ele flutua sobre a cena, sem trocar de elemento: as abas não "pulam".
  const topo = <div className="rt-cores rt-topo"><h1 className="rt-marca">Obra Digital</h1><div className="rt-abas">{pill}</div><div className="rt-topo-acoes">{acoesCab}</div></div>;
  const imersivo = tela === "torre";

  if (!dados) return <>{topo}<div className="rt min-h-[50vh] place-items-center">{falha ? <button type="button" className="rt-b" onClick={() => void carregar()}>Tentar de novo</button> : <Loader2 className="animate-spin text-[var(--muted-foreground)]" />}</div></>;

  return (
    <>
      {topo}
      {/* Celular: sino e + nos cantos de baixo, espelhados (na Torre eles ladeiam o Gravar). */}
      {tela !== "torre" && tela !== "teleprompter" && <div className="rt-cores rt-base-m">{podeAvisos ? <button type="button" className="rt-b rt-redondo" aria-label="Avisos no celular" onClick={() => setAvisos(true)}><Bell size={18} /></button> : <span />}<button type="button" className="rt-b rt-b-prog rt-prog-m" onClick={() => setProgramando(true)}><InstagramGlyph size={16} />Programar post</button><button type="button" className="rt-b rt-redondo" aria-label="Nova pauta" onClick={() => setEditor({ pauta: null })}><Plus size={19} /></button></div>}
      <div className={`rt${imersivo ? " rt-im" : ""}`} data-fora-do-vidro={imersivo ? "" : undefined}>
        {tela === "torre" && <TorreView onAvisos={podeAvisos && dados ? () => setAvisos(true) : undefined} onNova={() => setEditor({ pauta: null })} dados={dados} destaque={destaque} pecaNova={pecaNova} onAbrirIdeia={(id) => escolher(id)} onAdiantar={() => void adiantar()} onAbrirPauta={() => { setTela("pautas"); if (destaque) escolher(destaque.id); }} onGravar={() => { if (destaque && destaque.tipo === "reel" && (destaque.status === "pronta" || destaque.status === "gravada")) setGravando(destaque); else { setTela("pautas"); if (destaque) escolher(destaque.id); } }} />}
        {tela === "semana" && <SemanaView pautas={pautas} posts={posts} onAbrir={(id) => escolher(id)} onGravar={(p) => setGravando(p)} onCanteiro={() => setTela("torre")} onNova={() => setEditor({ pauta: null })} />}
        {tela === "numeros" && <NumerosView pautas={pautas} irPara={(t) => setTela(t)} />}
        {tela === "trofeus" && <TrofeusView />}
        {tela === "teleprompter" && <TeleprompterAba pautas={roteirosDaFila} onGravei={(id) => { const p = pautas.find((x) => x.id === id); if (p && p.status === "pronta") void status(p, "gravada", p.publicar_em ? "Boa. Aviso você na hora de postar." : "Boa. Falta postar."); else toast.success("Boa."); }} />}
        {tela === "instagram" && <InstagramObra inicial={params.get("sub") === "automacoes" ? "automations" : "posts"} />}
        {tela === "prancheta" && <PranchetaView pautas={pautas} abrirPauta={escrever} onAberta={() => setEscrever(null)} onFila={(_p, ver) => { void carregar(); if (ver) setTela("pautas"); }} />}
        {tela === "pautas" && <>
        <Faixa contagem={dados.contagem} ideias={ideias.length} rodada={dados.rodada} reserva={dados.reserva ?? 0} ocupado={ocupado} onCanteiro={() => setTela("torre")} onAdiantar={() => void adiantar()} onProgramar={() => setProgramando(true)} />
        <div className="rt-barra">
          {(["todos", "reel", "carrossel", "frase"] as const).map((t) => <button key={t} type="button" className={`rt-chip${tipoF === t ? " on" : ""}`} aria-pressed={tipoF === t} onClick={() => setTipoF(t)}>{t === "todos" ? "Todos" : t === "reel" ? "Reels" : t === "carrossel" ? "Carrosséis" : "Frases"}</button>)}
          <label className="rt-busca"><Search size={15} aria-hidden /><input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pauta…" aria-label="Buscar pauta" /></label>
        </div>
        <Kanban pautas={tipoF === "todos" ? pautas : pautas.filter((p) => p.tipo === tipoF)} metricas={metricas} ocupado={ocupado} filtro={busca}
          acoes={{ abrir: (id) => escolher(id), data: (p, programar) => escolher(p.id, programar ? "programar" : "data"), mover, gravar: (p) => (p.tipo === "reel" ? setGravando(p) : void copiar(p)), adiantar: () => void adiantar(), canteiro: () => setTela("torre") }} />
        <Ideias rodada={dados.rodada} ligadas={dados.config.ideias} onMudou={(parte) => setDados((d) => d && { ...d, ...parte, config: { ...d.config, ...(parte.config ?? {}) } })} />
        </>}
        <AnimatePresence>
          {pAberta && (
            <motion.div className="rt-sobre" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }} onClick={() => setEscolhida(null)}>
              <div className="rt-nav-wrap" onClick={(e) => e.stopPropagation()}>
                {vizinhas.length > 1 && <button type="button" className="rt-nav-lado ant" onClick={() => ir(-1)} aria-label="Ideia anterior"><ChevronLeft size={22} /></button>}
                <motion.section role="dialog" aria-modal="true" aria-label={pAberta.titulo}
                  layoutId={semMovimento || dir !== 0 ? undefined : `pauta-${pAberta.id}`}
                  className={`rt-cartao rt-carta-aberta ${pAberta.tipo}`}
                  transition={semMovimento ? { duration: 0 } : { type: "spring", stiffness: 320, damping: 32 }}>
                  <button type="button" className="rt-b rt-fechar" onClick={() => setEscolhida(null)} aria-label="Fechar"><X size={16} /></button>
                  <motion.div key={pAberta.id} initial={dir && !semMovimento ? { opacity: 0, x: dir * 36 } : false} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}>
                    {corpo(pAberta)}
                  </motion.div>
                  {vizinhas.length > 1 && <div className="rt-nav-baixo">
                    <button type="button" className="rt-b" onClick={() => ir(-1)} aria-label="Ideia anterior"><ChevronLeft size={18} /></button>
                    <span>{iAberta + 1} de {vizinhas.length}{pAberta.status === "sugerida" ? " no canteiro" : ""}</span>
                    <button type="button" className="rt-b" onClick={() => ir(1)} aria-label="Próxima ideia"><ChevronRight size={18} /></button>
                  </div>}
                </motion.section>
                {vizinhas.length > 1 && <button type="button" className="rt-nav-lado prox" onClick={() => ir(1)} aria-label="Próxima ideia"><ChevronRight size={22} /></button>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {agendando && <AgendarNoInstagram pauta={agendando} outras={pautas} onFechar={() => setAgendando(null)} onAgendada={(quando) => { const p = agendando; setAgendando(null); void mudar(p, { publicar_em: quando, programada: true }, "Agendado no Instagram. No horário, vai pro ar sozinho.").then(() => void carregar()); }} />}
      {programando && <AgendarNoInstagram outras={pautas} onFechar={() => setProgramando(false)} onAgendada={(quando, id) => { setProgramando(false); const p = pautas.find((x) => x.id === id); if (p) void mudar(p, { publicar_em: quando, programada: true }, "Programado. No horário, a pauta vai pro ar sozinha.").then(() => void carregar()); }} />}
      {gravando && <Teleprompter titulo={gravando.titulo} texto={textoFalado(gravando)} pautaId={gravando.id} onFechar={() => setGravando(null)} onGravei={gravando.status === "pronta" ? () => { void status(gravando, "gravada", gravando.publicar_em ? "Boa. Aviso você na hora de postar." : "Boa. Falta postar."); setGravando(null); setLendo(false); } : undefined} />}
      {editor && <EditorPauta pauta={editor.pauta} onFechar={() => setEditor(null)} onSalvou={(nova) => { trocar(nova); setEscolhida(nova.id); setLendo(false); setEditor(null); void carregar(); }} />}
      {avisos && <Avisos config={dados.config} contas={dados.contas} exemplo={fila.find((x) => x.status === "pronta") ?? null} onFechar={() => setAvisos(false)} onMudou={(config) => setDados((d) => d && { ...d, config })} />}
      <ConfirmActionModal open={Boolean(apagar)} title="Apagar esta pauta?" description="O roteiro some de vez." confirmLabel="Apagar" loading={ocupado} onCancel={() => setApagar(null)} onConfirm={excluir} />
    </>
  );
}

/** A legenda do post na carta: pronta pra copiar, com as hashtags. */
function Legenda({ pauta }: { pauta: Pauta }) {
  const [toda, setToda] = useState(false);
  const texto = legendaDe(pauta);
  if (!texto) return <div className="rt-leg vazia"><b>Legenda</b><span>Esta pauta veio sem legenda. Escreva em Editar; as próximas já chegam com ela.</span></div>;
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); toast.success("Legenda copiada"); } catch { setToda(true); toast.error("Não deu pra copiar. A legenda está aberta na tela."); } };
  return (
    <div className="rt-leg">
      <div className="rt-leg-cab"><b>Legenda do post</b><button type="button" className="rt-leg-copiar" onClick={() => void copiar()}><Copy size={14} />Copiar</button></div>
      <p className={toda ? "" : "curta"}>{texto}</p>
      {texto.split("\n").length > 4 || texto.length > 260 ? <button type="button" className="rt-leg-mais" onClick={() => setToda((v) => !v)}>{toda ? "Mostrar menos" : "Ver a legenda toda"}</button> : null}
    </div>
  );
}
