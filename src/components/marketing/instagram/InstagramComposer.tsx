"use client";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { Popover } from "@base-ui/react/popover";
import { ArrowDown, ArrowUp, CalendarDays, Check, CircleDashed, Film, Image as ImageIcon, Images, Loader2, Plus, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { DateCalendar } from "@/components/ui/DateInput";
import { TimeWheel } from "@/components/ui/TimeInput";
import { useModalOpen } from "@/hooks/useModalOpen";
import { getSupabaseClient } from "@/lib/supabase";
import { STUDIO_FORMATS, STUDIO_TIME_ZONE, studioDateKey, studioSchedule, validateStudioAssets, type InstagramStudioFormat, type StudioConnection, type StudioImageRatio } from "@/lib/marketing/instagram-studio";
import { prepareStudioImage, prepareStudioVideo, type StudioDraftAsset } from "@/lib/marketing/instagram-studio-media";
import { horariosDePico } from "@/lib/marketing/instagram-picos";
import { InstagramGlyph } from "@/components/marketing/InstagramReports";
import { InstagramIphone } from "./InstagramIphone";
import "./instagram-agendar.css";

async function request(url: string, body: unknown) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => null); if (!res.ok || !data) throw Object.assign(new Error(data?.error || "Não recebemos a confirmação do servidor. Verifique o envio antes de tentar novamente."), { status: res.status }); return data;
}

/** Post que já ocupa um dia (pauta marcada ou agendamento na fila do Instagram). */
/** `pronto`: já agendado no Instagram (verde). `fila`: marcado na fila, ainda sem agendar (amarelo). */
export type PostMarcado = { quando: string; titulo: string; tipo: string; estado: string; pronto: boolean; id?: string };
/** Pauta que pode ser programada nesta janela: escolhida, já aplica formato, legenda, dia e hora. */
export type EscolhaDePauta = { id: string; titulo: string; sub: string; formato: InstagramStudioFormat; legenda: string; quando?: string; abertura?: string; cta?: string; contexto?: string };

const FORMATOS: Array<{ id: InstagramStudioFormat; Icone: typeof ImageIcon }> = [
  { id: "image", Icone: ImageIcon }, { id: "carousel", Icone: Images }, { id: "reel", Icone: Film }, { id: "story", Icone: CircleDashed },
];
const PROPORCOES: Array<{ id: StudioImageRatio; rotulo: string }> = [{ id: "square", rotulo: "1:1" }, { id: "portrait", rotulo: "4:5" }, { id: "landscape", rotulo: "1,91:1" }];
const DIA_MS = 864e5;
const horaDe = (iso: string) => new Intl.DateTimeFormat("pt-BR", { timeZone: STUDIO_TIME_ZONE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
const meioDia = (dia: string) => new Date(`${dia}T12:00:00-03:00`);
const somaDias = (dia: string, n: number) => studioDateKey(new Date(meioDia(dia).getTime() + n * DIA_MS));
const minutos = (h: string) => { const [a, b] = h.split(":").map(Number); return a * 60 + (b || 0); };
const valeAgendar = (dia: string, hora: string) => { try { studioSchedule(`${dia}T${hora}`); return true; } catch { return false; } };

export function InstagramComposer({ connections, accountId, initialFormat, initialDate, initialCaption = "", onClose, onSaved, titulo: tituloFixo, contexto: contextoFixo, abertura: aberturaFixa, cta: ctaFixo, marcados: marcadosTodos = [], media = [], escolhas, escolhaInicial }: {
  connections: StudioConnection[]; accountId: string; initialFormat: InstagramStudioFormat; initialDate?: string; initialCaption?: string; onClose: () => void;
  /** `quando`: horário programado (ISO) ou null quando vai agora. */
  onSaved: (quando?: string | null, escolhaId?: string | null) => void;
  /** Pautas pendentes pra escolher na própria janela ("Programar post"). */
  escolhas?: EscolhaDePauta[];
  escolhaInicial?: string;
  /** Título da pauta (ou do post) mostrado no topo. */
  titulo?: string;
  /** Linha curta sob o título, ex.: "Da pauta · Reel". */
  contexto?: string;
  /** Abertura escolhida da pauta, oferecida como começo da legenda. */
  abertura?: string;
  /** Chamada pra ação oferecida no fim da legenda. */
  cta?: string;
  /** Dias que já têm post (ponto verde). */
  marcados?: PostMarcado[];
  /** Posts do perfil, pra calcular os horários de pico. */
  media?: Array<{ connection_id?: string; published_at: string; reach: number | null }>;
}) {
  useModalOpen(true);
  const [escolhaId, setEscolhaId] = useState<string | null>(escolhaInicial ?? escolhas?.[0]?.id ?? null);
  const escolha = escolhas?.find(e => e.id === escolhaId) ?? null;
  const titulo = escolhas ? escolha?.titulo : tituloFixo, contexto = escolhas ? escolha?.contexto : contextoFixo;
  const abertura = escolhas ? escolha?.abertura : aberturaFixa, cta = escolhas ? escolha?.cta : ctaFixo;
  const marcados = useMemo(() => marcadosTodos.filter(m => !m.id || m.id !== escolhaId), [marcadosTodos, escolhaId]);
  const [connectionId, setConnectionId] = useState(accountId);
  const inicial = escolhas?.find(e => e.id === (escolhaInicial ?? escolhas[0]?.id));
  const [format, setFormat] = useState(inicial?.formato ?? initialFormat);
  const [assets, setAssets] = useState<StudioDraftAsset[]>([]);
  const assetsRef = useRef(assets); assetsRef.current = assets;
  useEffect(() => () => assetsRef.current.forEach(asset => URL.revokeObjectURL(asset.url)), []);
  const [fit, setFit] = useState<"contain" | "cover">("contain");
  const [ratio, setRatio] = useState<StudioImageRatio>(initialFormat === "carousel" ? "portrait" : "square");
  const [caption, setCaption] = useState(inicial ? inicial.legenda : initialCaption);
  const [usou, setUsou] = useState({ abertura: false, cta: false });
  const [aba, setAba] = useState<"editar" | "ver">("editar");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [progress, setProgress] = useState("");
  const [confirmarAgora, setConfirmarAgora] = useState(false);
  const [calAberto, setCalAberto] = useState(false), [horaAberta, setHoraAberta] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const ticket = useRef<string | null>(null);
  const committedBody = useRef<Record<string, unknown> | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const account = connections.find(item => item.id === connectionId);

  const picos = useMemo(() => horariosDePico(media.filter(m => !m.connection_id || m.connection_id === connectionId)), [media, connectionId]);
  const hoje = studioDateKey(new Date());
  const [dia, setDia] = useState(() => {
    const d0 = inicial?.quando ?? initialDate;
    if (d0) return d0.slice(0, 10);
    const melhor = (picos.find(p => p.melhor) ?? picos[3]).hora;
    return valeAgendar(hoje, melhor) ? hoje : somaDias(hoje, 1);
  });
  const [hora, setHora] = useState(() => { const d0 = inicial?.quando ?? initialDate; return d0?.includes("T") ? d0.slice(11, 16) : (picos.find(p => p.melhor) ?? picos[3]).hora; });
  const dias = useMemo(() => Array.from({ length: 14 }, (_, k) => somaDias(hoje, k)), [hoje]);
  const porDia = useMemo(() => {
    const mapa = new Map<string, PostMarcado[]>();
    for (const m of marcados) { if (!m.quando) continue; const k = studioDateKey(m.quando); mapa.set(k, [...(mapa.get(k) ?? []), m]); }
    return mapa;
  }, [marcados]);
  const diasMarcados = useMemo(() => new Set(porDia.keys()), [porDia]);
  const diasProntos = useMemo(() => new Set(Array.from(porDia.entries()).filter(([, l]) => l.some(m => m.pronto)).map(([k]) => k)), [porDia]);
  const diasNaFila = useMemo(() => new Set(Array.from(porDia.entries()).filter(([, l]) => l.some(m => !m.pronto)).map(([k]) => k)), [porDia]);
  const pontos = (d: string) => <>{diasProntos.has(d) && <i className="ag-pt" aria-label="já tem post agendado" />}{diasNaFila.has(d) && <i className="ag-pt fila" aria-label="tem post na fila" />}</>;
  const doDia = porDia.get(dia) ?? [];
  const foraDaFaixa = !dias.slice(0, 7).includes(dia);
  const horaPersonalizada = !picos.some(p => p.hora === hora);

  const rotuloDia = (d: string) => {
    const k = Math.round((meioDia(d).getTime() - meioDia(hoje).getTime()) / DIA_MS);
    return k === 0 ? "hoje" : k === 1 ? "amanhã" : new Intl.DateTimeFormat("pt-BR", { timeZone: STUDIO_TIME_ZONE, weekday: "short" }).format(meioDia(d)).replace(".", "");
  };
  const numDia = (d: string) => Number(d.slice(8, 10));
  const quandoTexto = () => {
    const k = Math.round((meioDia(dia).getTime() - meioDia(hoje).getTime()) / DIA_MS);
    const d = k === 0 ? "hoje" : k === 1 ? "amanhã" : new Intl.DateTimeFormat("pt-BR", { timeZone: STUDIO_TIME_ZONE, weekday: "short", day: "numeric", month: "short" }).format(meioDia(dia)).replace(/\./g, "");
    return `${d} às ${hora}`;
  };

  async function addFiles(files: FileList | File[] | null) {
    const lista = files ? Array.from(files) : [];
    if (!lista.length) return;
    setBusy(true); setError("");
    const prepared: StudioDraftAsset[] = [];
    try {
      if (format === "carousel" ? assets.length + lista.length > 10 : lista.length > 1) throw new Error("Escolha até 10 imagens no carrossel ou um arquivo nos demais formatos.");
      for (const file of lista) prepared.push(file.type.startsWith("video/") || file.name.toLowerCase().endsWith(".mov") ? await prepareStudioVideo(file, format) : await prepareStudioImage(file, format, fit, ratio));
      if (format !== "carousel" || assets.length + prepared.length >= 2) validateStudioAssets(format, (format === "carousel" ? [...assets, ...prepared] : prepared).map(a => ({ type: a.type, size: a.file.size })));
      if (format !== "carousel") assets.forEach(a => URL.revokeObjectURL(a.url));
      setAssets(format === "carousel" ? [...assets, ...prepared] : prepared);
      ticket.current = null; committedBody.current = null;
    } catch (e) { prepared.forEach(a => URL.revokeObjectURL(a.url)); setError((e as Error).message); }
    finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  async function refazImagens(nextFit: "contain" | "cover", nextRatio: StudioImageRatio) {
    setBusy(true); setError(""); const replacements: StudioDraftAsset[] = [];
    try {
      for (const asset of assets) replacements.push(asset.type === "image/jpeg" ? { ...await prepareStudioImage(asset.source, format, nextFit, nextRatio), id: asset.id, altText: asset.altText } : asset);
      assets.filter(a => a.type === "image/jpeg").forEach(a => URL.revokeObjectURL(a.url)); setAssets(replacements); setFit(nextFit); setRatio(nextRatio);
      ticket.current = null; committedBody.current = null;
    } catch (e) { replacements.filter(a => a.type === "image/jpeg").forEach(a => URL.revokeObjectURL(a.url)); setError((e as Error).message); }
    finally { setBusy(false); }
  }
  function trocarFormato(next: InstagramStudioFormat) {
    if (next === format) return;
    assets.forEach(a => URL.revokeObjectURL(a.url)); setAssets([]); setFormat(next); ticket.current = null; committedBody.current = null;
    if (next === "carousel") setRatio("portrait");
  }
  function aplicarEscolha(id: string | null) {
    setEscolhaId(id); setUsou({ abertura: false, cta: false });
    const e = escolhas?.find(x => x.id === id);
    if (!e) return;
    trocarFormato(e.formato);
    setCaption(e.legenda);
    if (e.quando && valeAgendar(e.quando.slice(0, 10), e.quando.slice(11, 16))) { setDia(e.quando.slice(0, 10)); setHora(e.quando.slice(11, 16)); }
    ticket.current = null; committedBody.current = null;
  }
  function validate(timing: "now" | "schedule") {
    if (!account?.can_publish) throw new Error("Selecione uma conta com permissão para publicar.");
    if (!assets.length) throw new Error(format === "reel" ? "Escolha o vídeo do Reel." : format === "carousel" ? "Escolha de 2 a 10 imagens." : "Escolha a mídia da publicação.");
    validateStudioAssets(format, assets.map(a => ({ type: a.type, size: a.file.size })));
    if (Array.from(caption).length > 2200) throw new Error("Use até 2.200 caracteres na legenda.");
    return timing === "schedule" ? studioSchedule(`${dia}T${hora}`) : undefined;
  }
  async function publish(timing: "now" | "schedule") {
    setBusy(true); setError(""); setConfirmarAgora(false);
    try {
      if (!committedBody.current || committedBody.current.timing !== timing) {
        const scheduledAt = validate(timing);
        setProgress("Preparando envio seguro…");
        if (!ticket.current) {
          const signed = await request("/api/marketing/instagram/studio/uploads", { connectionId, format, ratio, assets: assets.map(a => ({ type: a.type, size: a.file.size })), previewSize: assets[0].poster.size });
          const blobs = [...assets.map(a => a.file), assets[0].poster];
          for (let index = 0; index < signed.uploads.length; index++) {
            setProgress(`Enviando arquivo ${index + 1} de ${signed.uploads.length}…`);
            const item = signed.uploads[index];
            const result = await getSupabaseClient().storage.from("criativos").uploadToSignedUrl(item.path, item.token, blobs[index], { contentType: item.type });
            if (result.error) throw new Error(result.error.message);
          }
          ticket.current = signed.ticket;
        }
        committedBody.current = { ticket: ticket.current, caption, timing, scheduledAt, altTexts: assets.map(a => a.altText) };
      }
      setProgress("Confirmando na agenda…");
      await request("/api/marketing/instagram/studio", committedBody.current);
      toast.success(timing === "schedule" ? `Agendado pra ${quandoTexto()}.` : "Publicação na fila de envio. Acompanhe o status no painel.");
      window.dispatchEvent(new Event("instagram-publication-updated")); onSaved((committedBody.current?.scheduledAt as string | undefined) ?? null, escolhaId); onClose();
    } catch (e) { setError((e as Error).message); if ([400, 403, 404].includes((e as { status?: number }).status ?? 0)) { committedBody.current = null; ticket.current = null; } }
    finally { setBusy(false); setProgress(""); }
  }
  useEffect(() => { if (!confirmarAgora) return; const t = setTimeout(() => setConfirmarAgora(false), 4000); return () => clearTimeout(t); }, [confirmarAgora]);

  const usarAbertura = () => { if (!abertura || usou.abertura) return; setCaption(c => abertura + (c ? `\n\n${c}` : "")); setUsou(u => ({ ...u, abertura: true })); };
  const usarCta = () => { if (usou.cta) return; const texto = cta || "Me conta aqui nos comentários."; setCaption(c => (c ? `${c}\n\n` : "") + texto); setUsou(u => ({ ...u, cta: true })); };
  const soltar = (e: DragEvent) => { e.preventDefault(); setArrastando(false); if (!busy) void addFiles(e.dataTransfer.files); };
  const aceita = format === "reel" ? "video/mp4,video/quicktime,.mov" : format === "story" ? "image/jpeg,image/png,image/webp,video/mp4" : "image/jpeg,image/png,image/webp";
  const pendente = committedBody.current?.timing as "now" | "schedule" | undefined;

  const botaoDia = (d: string, k: number) => <button type="button" key={d} className={`ag-dia${d === dia ? " on" : ""}${k >= 7 ? " ag-extra" : ""}`} onClick={() => setDia(d)} disabled={busy}>
    <span>{rotuloDia(d)}</span><b>{numDia(d)}</b><span className="ag-pts">{pontos(d)}</span>
  </button>;

  const calendario = <Popover.Root open={calAberto} onOpenChange={setCalAberto}>
    <Popover.Trigger className={`ag-dia ag-outro${foraDaFaixa ? " on" : ""}`} disabled={busy}>
      {foraDaFaixa ? <><span>{rotuloDia(dia)}</span><b>{numDia(dia)}</b><span className="ag-pts">{pontos(dia)}</span></> : <><span>outro</span><CalendarDays size={18} /></>}
    </Popover.Trigger>
    <Popover.Portal><Popover.Positioner sideOffset={8} className="app-date-positioner" style={{ zIndex: 1260 }}><Popover.Popup className="app-date-popup" aria-label="Escolher dia" onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
      <DateCalendar value={dia} min={hoje} marked={diasProntos} markedPending={diasNaFila} footer="Verde: agendado · amarelo: na fila" onChange={setDia} onClose={() => setCalAberto(false)} />
    </Popover.Popup></Popover.Positioner></Popover.Portal>
  </Popover.Root>;

  const legendaHora = (h: string) => {
    const perto = doDia.find(m => Math.abs(minutos(horaDe(m.quando)) - minutos(h)) < 60);
    return perto ? `post às ${horaDe(perto.quando)}` : "";
  };
  const melhor = picos.find(p => p.melhor);

  const campos = <>
    <section className="ag-sec ag-so-cel"><div className="ag-fmt-cel">{FORMATOS.map(({ id, Icone }) => <button type="button" key={id} className={id === format ? "on" : ""} onClick={() => trocarFormato(id)} disabled={busy}><Icone size={15} />{STUDIO_FORMATS[id]}</button>)}</div></section>
  </>;

  const seletor = escolhas && <section className="ag-sec"><div className="ag-rot">Pauta<em>{escolhas.length ? `${escolhas.length} pra programar` : "nenhuma pendente"}</em></div>
    <div className="ag-pautas">
      {escolhas.map(e => <button type="button" key={e.id} className={`ag-pt-op${e.id === escolhaId ? " on" : ""}`} disabled={busy} onClick={() => aplicarEscolha(e.id)}><b>{e.titulo}</b><small>{e.sub}</small></button>)}
      <button type="button" className={`ag-pt-op${escolhaId === null ? " on" : ""}`} disabled={busy} onClick={() => aplicarEscolha(null)}><b>Post avulso</b><small>sem pauta da fila</small></button>
    </div>
  </section>;

  const trilhoEsq = <div className="ag-trilho">
    {seletor}
    <section className="ag-sec ag-so-pc"><div className="ag-rot">Formato</div><div className="ag-fmt">{FORMATOS.map(({ id, Icone }) => <button type="button" key={id} aria-pressed={id === format} className={id === format ? "on" : ""} onClick={() => trocarFormato(id)} disabled={busy}><span className="ag-q"><Icone size={16} /></span>{STUDIO_FORMATS[id]}</button>)}</div></section>
    {campos}
    <section className="ag-sec"><div className="ag-rot">Mídia<em>{format === "reel" ? "MP4 ou MOV vertical" : format === "story" ? "imagem ou vídeo vertical" : format === "carousel" ? "2 a 10 imagens" : "JPG, PNG ou WebP"}</em></div>
      <input ref={input} type="file" className="sr-only" accept={aceita} multiple={format === "carousel"} onChange={e => void addFiles(e.target.files)} />
      <div className="ag-midias">
        {assets.map((asset, index) => <div className="ag-it" key={asset.id}>
          {asset.type.startsWith("video/") ? <video src={asset.url} muted playsInline preload="metadata" /> : <img src={asset.url} alt="" />}
          <span className="ag-it-nome">{asset.source.name}<small>{(asset.file.size / 1024 / 1024).toFixed(asset.file.size > 10 * 1024 * 1024 ? 0 : 1).replace(".", ",")} MB</small></span>
          {assets.length > 1 && <><button type="button" aria-label={`Mover mídia ${index + 1} para cima`} disabled={index === 0 || busy} onClick={() => setAssets(list => { const copy = [...list]; [copy[index - 1], copy[index]] = [copy[index], copy[index - 1]]; return copy; })}><ArrowUp size={14} /></button><button type="button" aria-label={`Mover mídia ${index + 1} para baixo`} disabled={index === assets.length - 1 || busy} onClick={() => setAssets(list => { const copy = [...list]; [copy[index + 1], copy[index]] = [copy[index], copy[index + 1]]; return copy; })}><ArrowDown size={14} /></button></>}
          <button type="button" aria-label={`Remover mídia ${index + 1}`} disabled={busy} onClick={() => { URL.revokeObjectURL(asset.url); setAssets(list => list.filter(a => a.id !== asset.id)); ticket.current = null; committedBody.current = null; }}><Trash2 size={14} /></button>
          {asset.type === "image/jpeg" && format !== "story" && <input className="ag-alt" aria-label={`Texto alternativo da imagem ${index + 1}`} placeholder="Texto alternativo (acessibilidade)" maxLength={1000} value={asset.altText} onChange={e => setAssets(list => list.map(a => a.id === asset.id ? { ...a, altText: e.target.value } : a))} />}
        </div>)}
        <button type="button" className="ag-chip ag-add" onClick={() => input.current?.click()} disabled={busy}>{busy && !progress ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}{assets.length ? (format === "carousel" ? "Adicionar imagens" : "Trocar arquivo") : "Escolher arquivo"}</button>
      </div>
      {(format === "image" || format === "carousel") && <>
        <div className="ag-chips" role="group" aria-label="Proporção">{PROPORCOES.map(p => <button type="button" key={p.id} className={`ag-chip${ratio === p.id ? " on" : ""}`} disabled={busy} onClick={() => assets.length ? void refazImagens(fit, p.id) : setRatio(p.id)}>{p.rotulo}</button>)}</div>
        {assets.some(a => a.type === "image/jpeg") && <div className="ag-chips" role="group" aria-label="Enquadramento"><button type="button" className={`ag-chip${fit === "contain" ? " on" : ""}`} disabled={busy} onClick={() => void refazImagens("contain", ratio)}>Imagem inteira</button><button type="button" className={`ag-chip${fit === "cover" ? " on" : ""}`} disabled={busy} onClick={() => void refazImagens("cover", ratio)}>Preencher</button></div>}
      </>}
    </section>
    <section className="ag-sec"><div className="ag-rot">Conta</div>
      {connections.length > 1
        ? <label className="ag-conta"><span className="ag-avr">{account?.profile_picture_url ? <img src={account.profile_picture_url} alt="" /> : <b>{account?.username.slice(0, 1).toUpperCase()}</b>}</span><select value={connectionId} onChange={e => { setConnectionId(e.target.value); ticket.current = null; committedBody.current = null; }} disabled={busy} aria-label="Conta do Instagram">{connections.map(c => <option value={c.id} key={c.id} disabled={!c.can_publish}>@{c.username}{!c.can_publish ? " · Reconectar" : ""}</option>)}</select></label>
        : <div className="ag-conta"><span className="ag-avr">{account?.profile_picture_url ? <img src={account.profile_picture_url} alt="" /> : <b>{account?.username.slice(0, 1).toUpperCase()}</b>}</span>@{account?.username}</div>}
    </section>
  </div>;

  const trilhoDir = <div className="ag-trilho ag-dir">
    <section className="ag-sec"><div className="ag-rot">{format === "story" ? "Identificação na agenda" : "Legenda"}<em>{Array.from(caption).length.toLocaleString("pt-BR")} / 2.200</em></div>
      <textarea className="ag-leg" value={caption} onChange={e => setCaption(e.target.value)} disabled={busy} placeholder={format === "story" ? "Não aparece no Story, só na sua agenda" : "Escreva a legenda"} />
      {format !== "story" && <div className="ag-chips">{abertura && <button type="button" className={`ag-chip${usou.abertura ? " on" : ""}`} onClick={usarAbertura} disabled={busy}><Sparkles size={13} />Abertura da pauta</button>}<button type="button" className={`ag-chip${usou.cta ? " on" : ""}`} onClick={usarCta} disabled={busy}><Plus size={13} />CTA</button></div>}
    </section>
    <section className="ag-sec"><div className="ag-rot">Dia<em>{(() => { const t = new Intl.DateTimeFormat("pt-BR", { timeZone: STUDIO_TIME_ZONE, month: "long", year: "numeric" }).format(meioDia(dia)); return t[0].toUpperCase() + t.slice(1); })()}</em></div>
      <div className="ag-dias">{dias.map(botaoDia)}{calendario}</div>
      {diasMarcados.size > 0 && <div className="ag-legpt">{diasProntos.size > 0 && <span><i />agendado</span>}{diasNaFila.size > 0 && <span><i className="fila" />na fila, ainda sem agendar</span>}</div>}
      {doDia.length > 0 && <div className={`ag-ja${doDia.every(m => !m.pronto) ? " fila" : ""}`}><Check size={14} /><span>Já tem nesse dia: {doDia.map(m => `${m.tipo} "${m.titulo}" às ${horaDe(m.quando)} (${m.estado})`).join(", ")}.</span></div>}
    </section>
    <section className="ag-sec"><div className="ag-rot">Hora<em>Fortaleza</em></div>
      <div className="ag-hrs">
        {picos.map(p => <button type="button" key={p.rotulo} className={hora === p.hora ? "on" : ""} disabled={busy || !valeAgendar(dia, p.hora)} onClick={() => setHora(p.hora)}>{p.hora}{legendaHora(p.hora) && <small>{legendaHora(p.hora)}</small>}</button>)}
        <Popover.Root open={horaAberta} onOpenChange={setHoraAberta}>
          <Popover.Trigger className={horaPersonalizada ? "on" : ""} disabled={busy}>{horaPersonalizada ? hora : "Outra"}</Popover.Trigger>
          <Popover.Portal><Popover.Positioner sideOffset={8} className="app-date-positioner" style={{ zIndex: 1260 }}><Popover.Popup className="app-date-popup app-time-popup" aria-label="Escolher horário" onMouseDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}>
            <TimeWheel value={hora} onChange={setHora} minuteStep={5} />
            <div className="app-date-footer app-time-footer"><span>Fortaleza (UTC−3)</span><button type="button" className="app-time-ok" onClick={() => setHoraAberta(false)}>OK</button></div>
          </Popover.Popup></Popover.Positioner></Popover.Portal>
        </Popover.Root>
      </div>
      <p className="ag-base">{melhor ? <>10 minutos antes dos seus picos de alcance, pelos posts dos últimos 12 meses. <b>{melhor.hora} rende mais.</b></> : "Horários padrão até termos posts suficientes pra medir seus picos."}</p>
      {!valeAgendar(dia, hora) && <p className="ag-aviso">Esse horário já passou ou está a menos de 5 minutos. Escolha outro.</p>}
    </section>
  </div>;

  const avatar = account?.profile_picture_url;
  return <Dialog open onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogContent className="ag" overlayClassName="ag-veu" showCloseButton={false}>
    <header className="ag-cab">
      <span className="ag-ig"><InstagramGlyph size={20} /></span>
      <div className="ag-cab-txt"><small>Agendar no Instagram</small><DialogTitle>{titulo || "Nova publicação"}</DialogTitle>{contexto && <span className="ag-pauta"><CalendarDays size={13} />{contexto}</span>}</div>
      <button type="button" className="ag-fechar" aria-label="Fechar" disabled={busy} onClick={onClose}><X size={18} /></button>
    </header>
    <div className="ag-seg" role="tablist"><button type="button" role="tab" aria-selected={aba === "editar"} className={aba === "editar" ? "on" : ""} onClick={() => setAba("editar")}>Editar</button><button type="button" role="tab" aria-selected={aba === "ver"} className={aba === "ver" ? "on" : ""} onClick={() => setAba("ver")}>Prévia</button></div>
    <div className="ag-corpo" data-aba={aba}>
      {trilhoEsq}
      <div className={`ag-palco${arrastando ? " arrastando" : ""}`} onDragOver={e => { e.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)} onDrop={soltar}>
        <InstagramIphone username={account?.username ?? ""} avatar={avatar} format={format} caption={caption} assets={assets.map(a => ({ url: a.url, type: a.type }))} ratio={ratio} onEscolher={() => input.current?.click()} />
      </div>
      {trilhoDir}
    </div>
    {error && <p className="ag-erro" role="alert">{error}</p>}
    <footer className="ag-rod">
      <div className="ag-resumo"><span className="ag-avr pq">{avatar ? <img src={avatar} alt="" /> : <b>{account?.username.slice(0, 1).toUpperCase()}</b>}</span><span>{progress || <>Vai ao ar <b>{quandoTexto()}</b><span className="ag-so-pc"> no @{account?.username}</span></>}</span></div>
      <span className="ag-esp" />
      <button type="button" className={`ag-b ag-agora${confirmarAgora ? " alerta" : ""}`} disabled={busy} onClick={() => confirmarAgora || pendente === "now" ? void publish("now") : setConfirmarAgora(true)}>{pendente === "now" ? "Verificar envio" : confirmarAgora ? "Toque de novo pra publicar" : "Publicar agora"}</button>
      <button type="button" className="ag-b ag-p" disabled={busy} onClick={() => void publish("schedule")}>{busy ? <Loader2 size={16} className="animate-spin" /> : <CalendarDays size={16} />}{busy ? "Enviando…" : pendente === "schedule" ? "Verificar envio" : "Agendar"}</button>
    </footer>
  </DialogContent></Dialog>;
}
