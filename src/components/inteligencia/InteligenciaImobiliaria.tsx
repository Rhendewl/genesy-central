"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { MarketingSkeleton } from "@/components/marketing/MarketingUI";
import { Segmented } from "@/components/ui/FormControls";
import { useSegmentIndicator } from "@/components/ui/useSegmentIndicator";
import { gerarAlertas, type Alerta, type PacoteInteligencia } from "@/lib/inteligencia/agregacao";
import type { PerfilId } from "@/lib/inteligencia/perfis";
import { AbaComoVender } from "./AbaComoVender";
import { AbaOndeVende } from "./AbaOndeVende";
import { AbaOQueVende } from "./AbaOQueVende";
import { AbaQuemCompra } from "./AbaQuemCompra";
import { Vazio } from "./ui";

type Aba = "onde" | "oque" | "quem" | "como";

const ABAS: Array<{ id: Aba; label: string; sub: string }> = [
  { id: "onde", label: "Onde vende", sub: "Mapa de calor e ranking" },
  { id: "oque", label: "O que vende", sub: "Tipologia, faixa e preço" },
  { id: "quem", label: "Quem compra", sub: "Perfis de comprador" },
  { id: "como", label: "Como vender", sub: "Formatos, ganchos, abordagem" },
];

const COR_ALERTA: Record<Alerta["tom"], string> = { oportunidade: "#fe7b4a", lideranca: "#27a3ff", trafego: "#27f2e6", comprador: "#a3e635", atencao: "#f59e0b" };

export function InteligenciaImobiliaria() {
  const [dados, setDados] = useState<PacoteInteligencia | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [aba, setAba] = useState<Aba>("onde");
  const [cidade, setCidade] = useState<"todos" | "jp" | "cab">("todos");
  const [selecionado, setSelecionado] = useState("altiplano-cabo-branco");
  const [zoom, setZoom] = useState(false);
  const [perfil, setPerfil] = useState<PerfilId>("investidor");
  const [indiceAlerta, setIndiceAlerta] = useState(0);
  const abas = useSegmentIndicator({ background: "var(--tab-active-bg)" });

  const carregar = useCallback(async () => {
    setCarregando(true);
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

  const alertas = useMemo(() => (dados ? gerarAlertas(dados) : []), [dados]);
  useEffect(() => {
    if (alertas.length < 2) return;
    const id = window.setInterval(() => setIndiceAlerta((i) => (i + 1) % alertas.length), 6000);
    return () => window.clearInterval(id);
  }, [alertas.length]);
  const alerta = alertas[indiceAlerta % Math.max(1, alertas.length)];

  const verBairro = (chave: string) => { setSelecionado(chave); setZoom(true); setAba("onde"); };

  return (
    <div className="pb-10">
      <Header
        title="Inteligência Imobiliária"
        subtitle="João Pessoa e Cabedelo · onde vende, o que vende, quem compra e como vender"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Segmented size="sm" aria-label="Cidade" value={cidade} onChange={setCidade} options={[{ value: "todos", label: "JP + Cabedelo" }, { value: "jp", label: "João Pessoa" }, { value: "cab", label: "Cabedelo" }]} />
            <button type="button" onClick={() => void carregar()} aria-label="Atualizar dados" title="Atualizar dados" className="grid h-9 w-9 place-items-center rounded-xl border transition-colors hover:bg-[var(--hover)]" style={{ borderColor: "var(--border)", color: "var(--icon)" }}>
              <RefreshCw size={14} className={carregando ? "animate-spin" : undefined} />
            </button>
          </div>
        }
      />
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 sm:px-6">
        {alertas.length > 0 && (
          <div aria-live="polite" className="flex min-h-12 items-center gap-3 overflow-hidden rounded-2xl border px-4 py-2.5" style={{ borderColor: "var(--glass-border)", background: "var(--glass-bg-soft)" }}>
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

        <nav ref={abas.trackRef} aria-label="Pilares" className="relative grid grid-cols-2 gap-1 rounded-2xl border p-1 md:grid-cols-4" style={{ borderColor: "var(--glass-border)", background: "var(--glass-bg-soft)" }}>
          {abas.indicator}
          {ABAS.map((a) => (
            <button key={a.id} type="button" data-active={aba === a.id} aria-pressed={aba === a.id} onClick={() => setAba(a.id)} className="relative z-[1] flex min-h-14 flex-col items-start justify-center rounded-xl px-3.5 py-2 text-left">
              <span className="text-[13px] font-semibold" style={{ color: aba === a.id ? "var(--text-title)" : "var(--text-subtitle)" }}>{a.label}</span>
              <span className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{a.sub}</span>
            </button>
          ))}
        </nav>

        {dados?.avisos.includes("migracao_pendente") && (
          <Vazio titulo="Banco ainda sem a atualização deste módulo" texto="A migration 20261210120000_inteligencia_imobiliaria.sql ainda não foi aplicada no Supabase. Os dados de mercado e os campos novos do VGV aparecem depois dela." />
        )}

        {carregando && !dados ? <MarketingSkeleton /> : erro && !dados ? (
          <Vazio titulo="Não foi possível carregar" texto={erro} acao={<button type="button" onClick={() => void carregar()} className="lc-btn mt-1 px-4 py-2 text-xs">Tentar de novo</button>} />
        ) : dados ? (
          <AnimatePresence mode="wait">
            <motion.div key={aba} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: [0.2, 0.8, 0.2, 1] }}>
              {aba === "onde" && <AbaOndeVende dados={dados} cidade={cidade} selecionado={selecionado} onSelecionar={setSelecionado} zoom={zoom} onZoom={setZoom} />}
              {aba === "oque" && <AbaOQueVende dados={dados} />}
              {aba === "quem" && <AbaQuemCompra dados={dados} perfil={perfil} onPerfil={setPerfil} onVerBairro={verBairro} onAbordar={() => setAba("como")} />}
              {aba === "como" && <AbaComoVender dados={dados} perfil={perfil} onPerfil={setPerfil} />}
            </motion.div>
          </AnimatePresence>
        ) : null}
      </div>
    </div>
  );
}
