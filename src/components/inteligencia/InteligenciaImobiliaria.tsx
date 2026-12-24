"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, FileDown, Loader2, MapPin, Megaphone, RefreshCw, Users } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { MarketingSkeleton } from "@/components/marketing/MarketingUI";
import { Segmented } from "@/components/ui/FormControls";
import { useSegmentIndicator } from "@/components/ui/useSegmentIndicator";
import { gerarAlertas, type Alerta, type PacoteInteligencia } from "@/lib/inteligencia/agregacao";
import type { PerfilId } from "@/lib/inteligencia/perfis";
import { respostasDosPilares, type PilarId } from "@/lib/inteligencia/respostas";
import { AbaComoVender } from "./AbaComoVender";
import { AbaOndeVende } from "./AbaOndeVende";
import { AbaOQueVende } from "./AbaOQueVende";
import { AbaQuemCompra } from "./AbaQuemCompra";
import { Vazio } from "./ui";

const ABAS: Array<{ id: PilarId; label: string; icone: typeof MapPin }> = [
  { id: "onde", label: "Onde vende", icone: MapPin },
  { id: "oque", label: "O que vende", icone: Building2 },
  { id: "quem", label: "Quem compra", icone: Users },
  { id: "como", label: "Como vender", icone: Megaphone },
];

const COR_ALERTA: Record<Alerta["tom"], string> = { oportunidade: "#f97316", lideranca: "#27a3ff", trafego: "#22d3ee", comprador: "#a3e635", atencao: "#f59e0b" };

export function InteligenciaImobiliaria() {
  const [dados, setDados] = useState<PacoteInteligencia | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [exportando, setExportando] = useState(false);
  const [aba, setAba] = useState<PilarId>("onde");
  const [cidade, setCidade] = useState<"todos" | "jp" | "cab">("todos");
  const [selecionado, setSelecionado] = useState("altiplano-cabo-branco");
  const [zoom, setZoom] = useState(false);
  const [perfil, setPerfil] = useState<PerfilId>("investidor");
  const [indiceAlerta, setIndiceAlerta] = useState(0);
  // Seleção padrão da plataforma: a luz branca que entra por cima, centrada na aba.
  const abas = useSegmentIndicator({ background: "var(--tab-active-bg)" });

  const carregar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCarregando(true);
    setErro("");
    try {
      const resposta = await fetch("/api/marketing/inteligencia", { cache: "no-store" });
      const json = await resposta.json();
      if (!resposta.ok) throw new Error(json.error || "Não foi possível carregar os dados");
      setDados(json);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível carregar os dados");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  const respostas = useMemo(() => (dados ? respostasDosPilares(dados) : null), [dados]);
  const alertas = useMemo(() => (dados ? gerarAlertas(dados) : []), [dados]);
  useEffect(() => {
    if (alertas.length < 2) return;
    const id = window.setInterval(() => setIndiceAlerta((i) => (i + 1) % alertas.length), 6000);
    return () => window.clearInterval(id);
  }, [alertas.length]);
  const alerta = alertas[indiceAlerta % Math.max(1, alertas.length)];

  const verBairro = (chave: string) => { setSelecionado(chave); setZoom(true); setAba("onde"); };

  const exportar = async () => {
    if (!dados || !respostas) return;
    setExportando(true);
    try {
      const { salvarResumoPdf } = await import("@/lib/inteligencia/resumo-pdf");
      await salvarResumoPdf(dados, respostas);
    } catch (e) {
      console.error(e);
      toast.error(e instanceof Error ? e.message : "Não foi possível gerar o PDF");
    } finally {
      setExportando(false);
    }
  };

  return (
    <div className="pb-10">
      <Header
        title="Inteligência Imobiliária"
        subtitle="João Pessoa e Cabedelo · onde vende, o que vende, quem compra e como vender"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented size="sm" aria-label="Cidade" value={cidade} onChange={setCidade} options={[{ value: "todos", label: "JP + Cabedelo" }, { value: "jp", label: "João Pessoa" }, { value: "cab", label: "Cabedelo" }]} />
            <button type="button" onClick={() => void exportar()} disabled={!dados || exportando} className="lc-btn inline-flex h-9 items-center gap-2 px-3.5 text-xs">
              {exportando ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
              {exportando ? "Gerando…" : "Resumo em PDF"}
            </button>
            <button type="button" onClick={() => void carregar()} aria-label="Atualizar dados" title="Atualizar dados" className="grid h-9 w-9 place-items-center rounded-xl border transition-colors hover:bg-[var(--hover)]" style={{ borderColor: "var(--border)", color: "var(--icon)" }}>
              <RefreshCw size={14} className={carregando ? "animate-spin" : undefined} />
            </button>
          </div>
        }
      />
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 sm:px-6">
        {alertas.length > 0 && (
          <div aria-live="polite" className="flex min-h-11 items-center gap-3 overflow-hidden rounded-2xl border px-4 py-2" style={{ borderColor: "var(--glass-border)", background: "var(--glass-bg-soft)" }}>
            <span className="flex shrink-0 items-center gap-2 text-[10px] font-semibold tracking-[.12em] text-emerald-400">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" /></span>
              AO VIVO
            </span>
            <AnimatePresence mode="wait">
              <motion.p key={`${indiceAlerta}-${alerta?.texto}`} className="min-w-0 flex-1 truncate text-[13px] sm:whitespace-normal" style={{ color: "var(--text-subtitle)" }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3 }}>
                <b style={{ color: COR_ALERTA[alerta.tom] }}>{alerta.titulo}</b> · {alerta.texto}
              </motion.p>
            </AnimatePresence>
            <span className="hidden shrink-0 text-[11px] tabular-nums sm:inline" style={{ color: "var(--muted-foreground)" }}>{(indiceAlerta % alertas.length) + 1} de {alertas.length}</span>
          </div>
        )}

        {/* Faixa dos pilares: navegação principal do módulo, fixa no topo ao rolar.
            O vidro fica no invólucro; a <nav> segue sem fundo para a luz da seleção. Sem respiro
            em cima: a luz da aba ativa nasce na linha superior da cápsula. */}
        <div className="sticky top-[calc(var(--topo-celular)+0.5rem)] z-30 md:top-2 overflow-hidden rounded-[20px] border px-1.5 pb-1.5 pt-0 shadow-[0_18px_40px_-24px_rgba(0,0,0,.7)] backdrop-blur-xl"
          style={{ borderColor: "color-mix(in srgb, var(--text-title) 14%, transparent)", background: "linear-gradient(180deg, color-mix(in srgb, var(--text-title) 6%, transparent), color-mix(in srgb, var(--text-title) 2%, transparent)), color-mix(in srgb, var(--background) 92%, transparent)" }}>
          <nav ref={abas.trackRef} aria-label="Pilares da inteligência" className="relative grid grid-cols-2 gap-1 md:grid-cols-4">
            {abas.indicator}
            {ABAS.map((a) => {
              const ativa = aba === a.id;
              const Icone = a.icone;
              return (
                <button key={a.id} type="button" data-active={ativa} aria-pressed={ativa} onClick={() => setAba(a.id)}
                  className="relative z-[1] flex min-h-[54px] flex-col items-center justify-center gap-0.5 rounded-[14px] px-3 pb-1.5 pt-2.5 text-center transition-colors">
                  <span className="flex items-center gap-2">
                    <Icone size={15} strokeWidth={2} style={{ color: ativa ? "var(--text-title)" : "var(--muted-foreground)" }} />
                    <span className="text-[13px] font-semibold sm:text-sm" style={{ color: ativa ? "var(--text-title)" : "var(--text-subtitle)" }}>{a.label}</span>
                  </span>
                  <span className="max-w-full truncate text-[11px]" style={{ color: ativa ? "var(--text-subtitle)" : "var(--muted-foreground)" }}>{respostas?.[a.id].curta ?? "…"}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {dados?.avisos.includes("migracao_pendente") && (
          <Vazio titulo="Banco ainda sem a atualização deste módulo" texto="A migration 20261210120000_inteligencia_imobiliaria.sql ainda não foi aplicada no Supabase. Os dados de mercado e os campos novos do VGV aparecem depois dela." />
        )}

        {carregando && !dados ? <MarketingSkeleton /> : erro && !dados ? (
          <Vazio titulo="Não foi possível carregar" texto={erro} acao={<button type="button" onClick={() => void carregar()} className="lc-btn mt-1 px-4 py-2 text-xs">Tentar de novo</button>} />
        ) : dados && respostas ? (
          <AnimatePresence mode="wait">
            <motion.div key={aba} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}>
              {aba === "onde" && <AbaOndeVende dados={dados} resposta={respostas.onde} cidade={cidade} selecionado={selecionado} onSelecionar={setSelecionado} zoom={zoom} onZoom={setZoom} />}
              {aba === "oque" && <AbaOQueVende dados={dados} resposta={respostas.oque} />}
              {aba === "quem" && <AbaQuemCompra dados={dados} resposta={respostas.quem} perfil={perfil} onPerfil={setPerfil} onVerBairro={verBairro} onAbordar={() => setAba("como")} />}
              {aba === "como" && <AbaComoVender dados={dados} resposta={respostas.como} perfil={perfil} onPerfil={setPerfil} onAtualizar={() => carregar(true)} />}
            </motion.div>
          </AnimatePresence>
        ) : null}
      </div>
    </div>
  );
}
