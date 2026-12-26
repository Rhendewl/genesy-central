"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Film, ImageUp, Loader2, Monitor, RotateCcw, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { Button } from "@/components/ui/button";
import { useSegmentIndicator } from "@/components/ui/useSegmentIndicator";
import { prepararVideo, SEGUNDOS_MAX } from "@/lib/video-de-fundo";
import { aplicarPapel, comVeu, ehVideo, lerPapel, PADRAO, papelGuardado, prepararEnvio, TELAS, type CampoDoPapel, type PapelDeParede, type Tela, type TemaDoPapel } from "@/lib/papel-de-parede";
import { useGlobalStore } from "@/store";

// ─────────────────────────────────────────────────────────────────────────────
// Configurações › Papel de parede
//
// Um fundo por tema (escuro e claro) e por tela (computador e celular). Vale para toda a
// equipe assim que a imagem ou o vídeo é enviado; quem está com a plataforma aberta vê ao recarregar.
// ─────────────────────────────────────────────────────────────────────────────

const VIDRO = { background: "var(--glass-bg)", border: "1px solid var(--glass-border)", boxShadow: "var(--glass-shadow)", backdropFilter: "blur(20px) saturate(160%)", WebkitBackdropFilter: "blur(20px) saturate(160%)" } as const;
const outro = (t: TemaDoPapel): TemaDoPapel => (t === "escuro" ? "claro" : "escuro");

async function chamar(init: RequestInit, busca = ""): Promise<PapelDeParede> {
  const r = await fetch(`/api/papel-de-parede${busca}`, init);
  const d = await r.json().catch(() => null);
  if (!r.ok || !d?.papel) throw new Error(d?.error ?? "Não foi possível salvar. Tente de novo.");
  return lerPapel(d.papel);
}

export default function PapelDeParedePage() {
  return <AdministrativeAccessGate><PapelDeParedeConteudo /></AdministrativeAccessGate>;
}

function PapelDeParedeConteudo() {
  const temaAtual = useGlobalStore(s => s.theme);
  const [tema, setTema] = useState<TemaDoPapel>(temaAtual === "light" ? "claro" : "escuro");
  const [papel, setPapel] = useState<PapelDeParede | null>(null);
  const [ocupado, setOcupado] = useState<CampoDoPapel | null>(null);
  /** Conversão do vídeo, de 0 a 1. */
  const [passo, setPasso] = useState<number | null>(null);
  const seg = useSegmentIndicator({ background: "var(--tab-active-bg)" });

  useEffect(() => {
    chamar({}).then(setPapel).catch(() => { setPapel(papelGuardado()); toast.error("Não consegui carregar o papel de parede atual."); });
  }, []);

  const mudar = async (campo: CampoDoPapel, acao: () => Promise<PapelDeParede>, aviso: string) => {
    if (ocupado) return;
    setOcupado(campo);
    try {
      const novo = await acao();
      setPapel(novo);
      aplicarPapel(novo);
      toast.success(aviso);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar. Tente de novo.");
    } finally {
      setOcupado(null);
      setPasso(null);
    }
  };

  const enviar = (tela: Tela, arquivo: File) => {
    const campo: CampoDoPapel = `${tema}_${tela}`;
    void mudar(campo, async () => {
      const form = new FormData();
      form.set("campo", campo);
      if (arquivo.type.startsWith("video/") || /\.(mp4|mov|webm|m4v)$/i.test(arquivo.name)) {
        setPasso(0);
        const pronto = await prepararVideo(arquivo, tela, setPasso);
        setPasso(null);
        if (pronto.cortado) toast.warning(`Usei os primeiros ${SEGUNDOS_MAX} segundos do vídeo.`);
        form.set("arquivo", new File([pronto.video], "fundo.mp4", { type: "video/mp4" }));
        form.set("capa", new File([pronto.capa], "capa.jpg", { type: "image/jpeg" }));
        return chamar({ method: "POST", body: form });
      }
      if (!arquivo.type.startsWith("image/")) throw new Error("Escolha uma imagem (JPG, PNG, WebP) ou um vídeo (MP4, MOV, WebM).");
      const pronto = await prepararEnvio(arquivo, tela);
      if (pronto.largura < TELAS[tela].largura / 2) toast.warning(`Essa imagem tem ${pronto.largura} × ${pronto.altura} px e pode ficar sem nitidez.`);
      form.set("arquivo", new File([pronto.arquivo], "fundo.jpg", { type: "image/jpeg" }));
      return chamar({ method: "POST", body: form });
    }, `Fundo do ${TELAS[tela].rotulo.toLowerCase()} atualizado`);
  };

  const repetir = (tela: Tela) => {
    const destino: CampoDoPapel = `${outro(tema)}_${tela}`;
    const form = new FormData();
    form.set("campo", destino);
    form.set("de", `${tema}_${tela}`);
    void mudar(destino, () => chamar({ method: "POST", body: form }), `Mesmo fundo no tema ${outro(tema)}`);
  };

  const tirar = (tela: Tela) => {
    const campo: CampoDoPapel = `${tema}_${tela}`;
    void mudar(campo, () => chamar({ method: "DELETE" }, `?campo=${campo}`), "Voltou ao fundo padrão");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 pb-24 sm:px-6">
      <div className="space-y-1 pt-5">
        <Link href="/configuracoes" className="inline-flex min-h-8 items-center gap-1.5 text-[12px] text-[var(--icon)] transition-colors hover:text-[var(--text-title)]">
          <ArrowLeft size={13} /> Configurações
        </Link>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl" style={{ color: "var(--text-title)", letterSpacing: "-0.02em" }}>Papel de parede</h1>
        <p className="text-[13px]" style={{ color: "var(--icon)" }}>Vale para toda a equipe. Cada tema tem o seu fundo, em imagem ou vídeo. O vídeo toca em laço, sem som, e a plataforma o deixa leve antes de enviar (até {SEGUNDOS_MAX} segundos).</p>
      </div>

      <div ref={seg.trackRef} role="group" aria-label="Tema" className="relative grid w-full grid-cols-2 rounded-xl p-1 sm:w-72" style={VIDRO}>
        {seg.indicator}
        {(["escuro", "claro"] as const).map(t => (
          <button key={t} type="button" data-active={tema === t} aria-pressed={tema === t} onClick={() => setTema(t)} className="relative z-[1] h-10 rounded-lg text-[13px] font-medium" style={{ color: tema === t ? "var(--text-title)" : "var(--text-muted)" }}>
            Tema {t}
          </button>
        ))}
      </div>

      <div className="grid items-stretch gap-4 md:grid-cols-[1.65fr_1fr]">
        {(["computador", "celular"] as const).map(tela => {
          const campo: CampoDoPapel = `${tema}_${tela}`;
          const url = papel?.[campo] ?? null;
          return (
            <CartaoDeFundo
              key={tela} tela={tela} tema={tema} url={url} carregando={!papel}
              ocupado={ocupado === campo || ocupado === `${outro(tema)}_${tela}`} travado={!papel || !!ocupado} passo={ocupado === campo ? passo : null}
              onArquivo={f => enviar(tela, f)} onTirar={() => tirar(tela)}
              onRepetir={url && papel?.[`${outro(tema)}_${tela}`] !== url ? () => repetir(tela) : undefined}
            />
          );
        })}
      </div>
    </div>
  );
}

function CartaoDeFundo({ tela, tema, url, carregando, ocupado, travado, passo, onArquivo, onTirar, onRepetir }: {
  tela: Tela; tema: TemaDoPapel; url: string | null; carregando: boolean; ocupado: boolean; travado: boolean; passo: number | null;
  onArquivo: (f: File) => void; onTirar: () => void; onRepetir?: () => void;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const [sobre, setSobre] = useState(false);
  const { rotulo, largura, altura } = TELAS[tela];
  const Icone = tela === "computador" ? Monitor : Smartphone;
  const escolher = () => { if (!travado) campo.current?.click(); };
  return (
    <section aria-label={rotulo} className="flex flex-col gap-4 rounded-2xl p-5" style={VIDRO}>
      <div className="flex items-center gap-3">
        <Icone size={19} strokeWidth={1.7} style={{ color: "var(--text-title)" }} />
        <div>
          <h2 className="text-[15px] font-semibold leading-tight" style={{ color: "var(--text-title)" }}>{rotulo}</h2>
          <p className="mt-0.5 text-[12px]" style={{ color: "var(--text-card-subtle)" }}>{largura} × {altura} px, {tela === "computador" ? "deitada" : "em pé"}</p>
        </div>
      </div>

      <div className="flex flex-1 items-center justify-center">
        <button
          type="button" onClick={escolher} disabled={travado} aria-label={`Escolher fundo do ${rotulo.toLowerCase()}`}
          onDragOver={e => { e.preventDefault(); setSobre(true); }} onDragLeave={() => setSobre(false)}
          onDrop={e => { e.preventDefault(); setSobre(false); const f = e.dataTransfer.files[0]; if (f && !travado) onArquivo(f); }}
          className={`group relative block overflow-hidden bg-cover bg-center ${tela === "computador" ? "w-full rounded-xl" : "w-[150px] rounded-[22px]"} ${carregando ? "animate-pulse" : ""}`}
          style={{ aspectRatio: `${largura} / ${altura}`, backgroundColor: "var(--hover)", backgroundImage: carregando ? undefined : url ? comVeu(url, tema) : `url("${PADRAO[tema]}")`, boxShadow: sobre ? "0 0 0 2px #27a3ff" : "0 0 0 1px var(--glass-border)" }}
        >
          <Miniatura tela={tela} tema={tema} />
          {ehVideo(url) && !ocupado && <span className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[12px] font-medium text-white transition-opacity group-hover:opacity-0"><Film size={13} />Vídeo</span>}
          <span className={`absolute inset-0 grid place-items-center bg-black/55 text-[13px] font-medium text-white transition-opacity ${ocupado || sobre ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
            {ocupado ? <span className="flex flex-col items-center gap-2 px-2 text-center"><Loader2 size={22} className="animate-spin" />{passo !== null && <span className="tabular-nums">Preparando vídeo {Math.round(passo * 100)}%</span>}</span> : <span className="flex flex-col items-center gap-2 px-2 text-center"><ImageUp size={20} />{sobre ? "Solte aqui" : "Escolher"}</span>}
          </span>
        </button>
      </div>

      <div className="flex flex-col gap-2">
        <Button type="button" size="lg" fullWidth onClick={escolher} disabled={travado}><ImageUp />{url ? "Trocar imagem ou vídeo" : "Enviar imagem ou vídeo"}</Button>
        {onRepetir && <Button type="button" size="lg" variant="outline" className="!bg-[var(--hover)] !border-[var(--glass-border)]" fullWidth onClick={onRepetir} disabled={travado}>Usar também no tema {outro(tema)}</Button>}
        {url && <Button type="button" size="lg" variant="ghost" fullWidth onClick={onTirar} disabled={travado}><RotateCcw />Voltar ao padrão</Button>}
      </div>
      <input ref={campo} type="file" accept="image/*,video/mp4,video/quicktime,video/webm" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onArquivo(f); }} />
    </section>
  );
}

/** Esboço da plataforma por cima do fundo, para dar ideia de como fica. */
function Miniatura({ tela, tema }: { tela: Tela; tema: TemaDoPapel }) {
  const vidro = { background: tema === "escuro" ? "rgba(14,16,19,.5)" : "rgba(250,251,252,.6)", border: `1px solid ${tema === "escuro" ? "rgba(255,255,255,.14)" : "rgba(120,130,140,.28)"}`, backdropFilter: "blur(5px)", WebkitBackdropFilter: "blur(5px)" };
  if (tela === "computador") return (
    <span aria-hidden="true" className="absolute inset-[4%] flex gap-[3%]">
      <span className="w-[5%] rounded-md" style={vidro} />
      <span className="grid flex-1 grid-cols-3 grid-rows-[1fr_1.7fr] gap-[4%]"><span className="rounded-lg" style={vidro} /><span className="rounded-lg" style={vidro} /><span className="rounded-lg" style={vidro} /><span className="col-span-3 rounded-lg" style={vidro} /></span>
    </span>
  );
  return (
    <span aria-hidden="true" className="absolute inset-x-[7%] bottom-[3%] top-[8%] flex flex-col gap-[3%]">
      <span className="h-[20%] rounded-lg" style={vidro} /><span className="flex h-[17%] gap-[6%]"><span className="flex-1 rounded-lg" style={vidro} /><span className="flex-1 rounded-lg" style={vidro} /></span><span className="flex-1 rounded-lg" style={vidro} /><span className="h-[7%] rounded-full" style={vidro} />
    </span>
  );
}
