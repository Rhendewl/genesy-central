"use client";

// ─────────────────────────────────────────────────────────────────────────────
// Gerenciador do Tráfego — conta → campanhas → conjuntos → anúncios, como no
// Gerenciador de Anúncios da Meta, com visão geral, funil e painel de detalhe.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useState } from "react";
import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  ChevronRight, ExternalLink, Film, Image as ImageIcon, Images, Layers, Megaphone,
  PanelRight, Plug, RefreshCw, Users, X,
} from "lucide-react";
import { format, endOfMonth, startOfMonth, subDays } from "date-fns";
import type { AdPlatformAccount } from "@/types";
import { cn } from "@/lib/utils";
import { privateFinancialValue, useFinancialPrivacyStore } from "@/store/financial-privacy";
import {
  linkMeta, rotuloOrcamento, serieDiaria, somar, statusMeta, totaisPor,
  type TomStatus, type Totais,
} from "@/lib/trafego-gerenciador";
import {
  useDadosConta, useGastoPorConta,
  type AnuncioG, type CampanhaG, type ConjuntoG,
} from "@/hooks/useGerenciadorTrafego";

// ── Formatos ─────────────────────────────────────────────────────────────────

const brl = (v: number | null | undefined, casas = 0) =>
  v == null ? "—" : privateFinancialValue(new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: casas, minimumFractionDigits: casas }).format(v));
const inteiro = (v: number | null | undefined) => (v == null ? "—" : new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(v));
const pct = (v: number | null | undefined) => (v == null ? "—" : `${v.toFixed(2).replace(".", ",")}%`);
const custo = (v: number | null | undefined) => brl(v, v != null && v < 100 ? 2 : 0);

const TOM: Record<TomStatus, string> = {
  ativo: "#3fbf7f",
  pausado: "#d9a13b",
  problema: "#e0584f",
  encerrado: "var(--icon)",
};

type Nivel = "campanhas" | "conjuntos" | "anuncios";
type Detalhe = { tipo: "campanha" | "conjunto" | "anuncio"; id: string } | null;

const VAZIO: Totais = somar([]);

// ── Peças pequenas ───────────────────────────────────────────────────────────

function Ponto({ tom }: { tom: TomStatus }) {
  return <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: TOM[tom] }} />;
}

function Status({ effective, status }: { effective?: string | null; status?: string | null }) {
  const s = statusMeta(effective, status);
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium" style={{ color: s.tom === "encerrado" ? "var(--icon)" : TOM[s.tom] }}>
      <Ponto tom={s.tom} />{s.rotulo}
    </span>
  );
}

function Formato({ formato }: { formato: AnuncioG["formato"] }) {
  const Icone = formato === "video" ? Film : formato === "carrossel" ? Images : ImageIcon;
  const rotulo = formato === "video" ? "Vídeo" : formato === "carrossel" ? "Carrossel" : "Imagem";
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur">
      <Icone size={11} />{rotulo}
    </span>
  );
}

function Kpi({ rotulo, valor, dica }: { rotulo: string; valor: string; dica?: string }) {
  return (
    <div className="lc-card px-4 py-3 min-w-0">
      <p className="text-[11px] uppercase tracking-wide text-[var(--icon)]">{rotulo}</p>
      <p className="mt-1 truncate text-lg font-semibold text-[var(--text-title)]">{valor}</p>
      {dica && <p className="mt-0.5 truncate text-[11px] text-[var(--icon)]">{dica}</p>}
    </div>
  );
}

function Grafico({ serie, altura = 170 }: { serie: Array<{ date: string; gasto: number; resultados: number }>; altura?: number }) {
  const oculto = useFinancialPrivacyStore(s => s.valuesHidden);
  return (
    <div style={{ height: altura }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={serie} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
          <XAxis dataKey="date" tickFormatter={d => d.slice(8, 10)} tick={{ fontSize: 10, fill: "var(--icon)" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
          <YAxis yAxisId="g" hide />
          <YAxis yAxisId="r" hide orientation="right" />
          <Tooltip
            cursor={{ fill: "var(--hover)" }}
            contentStyle={{ background: "var(--bg-modal)", border: "1px solid var(--border-modal)", borderRadius: 12, fontSize: 12 }}
            labelFormatter={d => `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}`}
            formatter={(v, n) => (n === "gasto" ? [oculto ? "••••" : brl(Number(v)), "Gasto"] : [inteiro(Number(v)), "Resultados"])}
          />
          <Bar yAxisId="g" dataKey="gasto" fill="#4a8fd4" fillOpacity={0.35} radius={[4, 4, 0, 0]} />
          <Line yAxisId="r" dataKey="resultados" stroke="#8fefff" strokeWidth={2} dot={false} type="monotone" />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

function Funil({ t }: { t: Totais }) {
  const etapas = [
    { rotulo: "Impressões", valor: t.impressoes, taxa: null as string | null },
    { rotulo: "Cliques no link", valor: t.cliques, taxa: t.ctr != null ? `CTR ${pct(t.ctr)}` : null },
    { rotulo: "Resultados", valor: t.resultados, taxa: t.conversao != null ? `${pct(t.conversao)} dos cliques` : null },
  ];
  // Escala log: impressões, cliques e resultados ficam em ordens de grandeza diferentes
  const max = Math.log10(Math.max(1, etapas[0].valor) + 1);
  const largura = (v: number) => (v > 0 ? Math.max(4, (Math.log10(v + 1) / max) * 100) : 0);
  return (
    <div className="space-y-2.5">
      {etapas.map((e, i) => (
        <div key={e.rotulo}>
          <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
            <span className="text-[var(--icon)]">{e.rotulo}</span>
            <span className="font-semibold text-[var(--text-title)]">{inteiro(e.valor)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full" style={{ background: "var(--glass-bg-soft)" }}>
            <div className="h-full rounded-full" style={{ width: `${largura(e.valor)}%`, background: i === 2 ? "#8fefff" : "#4a8fd4", opacity: i === 0 ? 0.45 : i === 1 ? 0.7 : 1 }} />
          </div>
          {e.taxa && <p className="mt-0.5 text-[10px] text-[var(--icon)]">{e.taxa}</p>}
        </div>
      ))}
    </div>
  );
}

function Miniatura({ src, formato, className }: { src: string | null; formato?: AnuncioG["formato"]; className?: string }) {
  const [falhou, setFalhou] = useState(false);
  return (
    <div className={cn("relative overflow-hidden bg-[var(--glass-bg-soft)]", className)}>
      {src && !falhou ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" onError={() => setFalhou(true)} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[var(--icon)]"><ImageIcon size={22} /></div>
      )}
      {formato && <div className="absolute left-2 top-2"><Formato formato={formato} /></div>}
    </div>
  );
}

// ── Tela ─────────────────────────────────────────────────────────────────────

interface Props {
  accounts: AdPlatformAccount[];
  year: number;
  month: number;
  revision: number;
  onSync: (accountId: string) => void;
  syncing: Record<string, boolean>;
}

const CONTA_KEY = "trafego:gerenciador:conta";

export function GerenciadorTrafego({ accounts, year, month, revision, onSync, syncing: syncingMap }: Props) {
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  useEffect(() => {
    try { setSelectedAccountId(window.localStorage.getItem(CONTA_KEY)); } catch { /* sem storage */ }
  }, []);
  const onSelectAccount = (id: string) => {
    setSelectedAccountId(id);
    try { window.localStorage.setItem(CONTA_KEY, id); } catch { /* sem storage */ }
  };
  useFinancialPrivacyStore(s => s.valuesHidden);

  // Período: mês escolhido (até hoje no mês atual); o gráfico pega os 14 dias até o fim.
  const { since, until, desde } = useMemo(() => {
    const ref = new Date(year, month - 1, 1);
    const hoje = new Date();
    const atual = year === hoje.getFullYear() && month === hoje.getMonth() + 1;
    const fim = atual ? hoje : endOfMonth(ref);
    const ini = startOfMonth(ref);
    const chart = subDays(fim, 13);
    return {
      since: format(ini, "yyyy-MM-dd"),
      until: format(fim, "yyyy-MM-dd"),
      desde: format(chart < ini ? chart : ini, "yyyy-MM-dd"),
    };
  }, [year, month]);

  const contasBase = useMemo(() => [...accounts].sort((a, b) => a.account_name.localeCompare(b.account_name)), [accounts]);
  const gastoContas = useGastoPorConta(contasBase.map(c => c.id), since, until, revision);
  // Conectadas primeiro, depois quem mais gastou no mês
  const contas = useMemo(
    () => [...contasBase].sort((a, b) =>
      Number(b.status === "connected") - Number(a.status === "connected")
      || (gastoContas[b.id] ?? 0) - (gastoContas[a.id] ?? 0)),
    [contasBase, gastoContas],
  );
  const contaId = selectedAccountId && contas.some(c => c.id === selectedAccountId) ? selectedAccountId : contas[0]?.id ?? null;
  const conta = contas.find(c => c.id === contaId) ?? null;

  const syncing = !!(contaId && syncingMap[contaId]);
  const sincronizar = () => { if (contaId) onSync(contaId); };

  const { dados, carregando, erro } = useDadosConta(contaId, desde, until, revision);

  const [nivel, setNivel] = useState<Nivel>("campanhas");
  const [campanhaSel, setCampanhaSel] = useState<string | null>(null);
  const [conjuntoSel, setConjuntoSel] = useState<string | null>(null);
  const [detalhe, setDetalhe] = useState<Detalhe>(null);
  const [soAtivos, setSoAtivos] = useState(false);

  // Trocar de conta volta para o topo
  useEffect(() => { setNivel("campanhas"); setCampanhaSel(null); setConjuntoSel(null); setDetalhe(null); }, [contaId]);

  // ── Totais ────────────────────────────────────────────────────────────────
  const calc = useMemo(() => {
    if (!dados) return null;
    const noPeriodo = <T extends { date: string }>(rows: T[]) => rows.filter(r => r.date >= since);
    const mc = noPeriodo(dados.metricasCampanha);
    const ma = noPeriodo(dados.metricasAnuncio);
    const conjuntoDoAnuncio = new Map(dados.anuncios.map(a => [a.id, a.adset_id]));
    return {
      porCampanha: totaisPor(mc, r => r.campaign_id),
      porAnuncio: totaisPor(ma, r => r.ad_id),
      porConjunto: totaisPor(ma, r => conjuntoDoAnuncio.get(r.ad_id)),
      conta: somar(mc),
      conjuntoDoAnuncio,
    };
  }, [dados, since]);

  const campanha = dados?.campanhas.find(c => c.id === campanhaSel) ?? null;
  const conjunto = dados?.conjuntos.find(c => c.id === conjuntoSel) ?? null;

  const ativo = (effective?: string | null, status?: string | null) => statusMeta(effective, status).tom === "ativo";
  const porGasto = <T extends { id: string }>(lista: T[], mapa?: Map<string, Totais>) =>
    [...lista].sort((a, b) => (mapa?.get(b.id)?.gasto ?? 0) - (mapa?.get(a.id)?.gasto ?? 0));

  const campanhas = useMemo(() => {
    if (!dados || !calc) return [];
    const l = dados.campanhas.filter(c => !soAtivos || ativo(null, c.status) || (calc.porCampanha.get(c.id)?.gasto ?? 0) > 0);
    return porGasto(l, calc.porCampanha);
  }, [dados, calc, soAtivos]);

  const conjuntos = useMemo(() => {
    if (!dados || !calc) return [];
    const l = dados.conjuntos
      .filter(c => !campanhaSel || c.campaign_id === campanhaSel)
      .filter(c => !soAtivos || ativo(c.effective_status, c.status) || (calc.porConjunto.get(c.id)?.gasto ?? 0) > 0);
    return porGasto(l, calc.porConjunto);
  }, [dados, calc, campanhaSel, soAtivos]);

  const anuncios = useMemo(() => {
    if (!dados || !calc) return [];
    const l = dados.anuncios
      .filter(a => !campanhaSel || a.campaign_id === campanhaSel)
      .filter(a => !conjuntoSel || a.adset_id === conjuntoSel)
      .filter(a => !soAtivos || ativo(a.effective_status, a.status) || (calc.porAnuncio.get(a.id)?.gasto ?? 0) > 0);
    return porGasto(l, calc.porAnuncio);
  }, [dados, calc, campanhaSel, conjuntoSel, soAtivos]);

  // Visão geral do nível atual (conta, campanha ou conjunto)
  const visao = useMemo(() => {
    if (!dados || !calc) return null;
    if (conjuntoSel) {
      const ids = new Set(dados.anuncios.filter(a => a.adset_id === conjuntoSel).map(a => a.id));
      const rows = dados.metricasAnuncio.filter(r => ids.has(r.ad_id));
      return { titulo: conjunto?.name ?? "Conjunto", t: calc.porConjunto.get(conjuntoSel) ?? VAZIO, serie: serieDiaria(rows, until) };
    }
    if (campanhaSel) {
      const rows = dados.metricasCampanha.filter(r => r.campaign_id === campanhaSel);
      return { titulo: campanha?.name ?? "Campanha", t: calc.porCampanha.get(campanhaSel) ?? VAZIO, serie: serieDiaria(rows, until) };
    }
    return { titulo: conta?.account_name ?? "Conta", t: calc.conta, serie: serieDiaria(dados.metricasCampanha, until) };
  }, [dados, calc, campanhaSel, conjuntoSel, campanha, conjunto, conta, until]);

  // ── Navegação ─────────────────────────────────────────────────────────────
  const abrirCampanha = (id: string) => { setCampanhaSel(id); setConjuntoSel(null); setNivel("conjuntos"); };
  const abrirConjunto = (c: ConjuntoG) => { setCampanhaSel(c.campaign_id); setConjuntoSel(c.id); setNivel("anuncios"); };
  const irPara = (alvo: "conta" | "campanha") => {
    if (alvo === "conta") { setCampanhaSel(null); setConjuntoSel(null); setNivel("campanhas"); }
    else { setConjuntoSel(null); setNivel("conjuntos"); }
  };

  const semNivelAnuncio = !!dados && dados.campanhas.length > 0 && dados.conjuntos.length === 0 && dados.anuncios.length === 0;

  // ── Sem contas ────────────────────────────────────────────────────────────
  if (contas.length === 0) {
    return (
      <div className="lc-card flex flex-col items-center gap-3 px-6 py-14 text-center">
        <Plug size={22} className="text-[var(--icon)]" />
        <p className="font-semibold text-[var(--text-title)]">Nenhuma conta de anúncios conectada</p>
        <p className="max-w-sm text-sm text-[var(--icon)]">Conecte uma conta da Meta na aba Integrações para ver campanhas, conjuntos e anúncios aqui.</p>
      </div>
    );
  }

  const totalContas = Object.values(gastoContas).reduce((s, v) => s + v, 0);
  const linkTrilha = conjunto
    ? linkMeta(conta?.account_id, "adsets", conjunto.external_id)
    : linkMeta(conta?.account_id, "campaigns", campanha?.external_id);

  return (
    <div className={cn("grid gap-4 md:grid-cols-[240px_minmax(0,1fr)] md:items-stretch", detalhe && "xl:grid-cols-[240px_minmax(0,1fr)_320px]")}>
      {/* ── Contas: acompanha a altura do conteúdo e rola por dentro ───── */}
      <div className="relative md:min-h-[480px]">
      <aside className="lc-card flex min-h-0 flex-col overflow-hidden md:absolute md:inset-0">
        <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--icon)]">Contas de anúncios</p>
          <button
            onClick={sincronizar}
            disabled={syncing}
            title="Sincronizar com a Meta"
            aria-label="Sincronizar com a Meta"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#4a8fd4] hover:bg-[#4a8fd4]/10 disabled:opacity-40"
          >
            <RefreshCw size={13} className={syncing ? "animate-spin" : ""} />
          </button>
        </div>
        <div className="flex gap-1.5 overflow-x-auto px-2 pb-2 md:block md:flex-1 md:space-y-0.5 md:overflow-y-auto md:overflow-x-hidden scrollbar-thin">
          {contas.map(c => {
            const sel = c.id === contaId;
            const conectada = c.status === "connected";
            return (
              <button
                key={c.id}
                onClick={() => onSelectAccount(c.id)}
                className={cn(
                  "flex w-[200px] shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors md:w-full",
                  sel ? "bg-[var(--segment-active-bg)]" : "hover:bg-[var(--hover)]",
                )}
                style={sel ? { boxShadow: "var(--segment-active-shadow)" } : undefined}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-[var(--text-title)]" style={{ background: "var(--glass-bg-soft)" }}>
                  {iniciais(c.account_name)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-[var(--text-title)]">{c.account_name}</span>
                  <span className="flex items-center gap-1.5 truncate text-[11px] text-[var(--icon)]">
                    {!conectada && <Ponto tom="problema" />}
                    {c.client?.name ?? (conectada ? "Sem cliente" : "Desconectada")}
                  </span>
                </span>
                <span className="shrink-0 text-[11px] font-semibold text-[var(--text-title)]">{brl(gastoContas[c.id] ?? 0)}</span>
              </button>
            );
          })}
        </div>
        <div className="hidden items-center justify-between border-t px-4 py-2.5 text-[11px] md:flex" style={{ borderColor: "var(--border)" }}>
          <span className="text-[var(--icon)]">{contas.length} {contas.length === 1 ? "conta" : "contas"} · no mês</span>
          <span className="font-semibold text-[var(--text-title)]">{brl(totalContas)}</span>
        </div>
      </aside>
      </div>

      {/* ── Conteúdo ───────────────────────────────────────────────────── */}
      <section className="min-w-0 space-y-4">
        {/* Trilha */}
        <nav className="flex min-w-0 flex-wrap items-center gap-1 text-sm">
          <button onClick={() => irPara("conta")} className={cn("truncate rounded-lg px-2 py-1 hover:bg-[var(--hover)]", !campanhaSel ? "font-semibold text-[var(--text-title)]" : "text-[var(--icon)]")}>
            {conta?.account_name}
          </button>
          {campanha && (<>
            <ChevronRight size={14} className="text-[var(--icon)]" />
            <button onClick={() => irPara("campanha")} className={cn("max-w-[260px] truncate rounded-lg px-2 py-1 hover:bg-[var(--hover)]", !conjuntoSel ? "font-semibold text-[var(--text-title)]" : "text-[var(--icon)]")}>
              {campanha.name}
            </button>
          </>)}
          {conjunto && (<>
            <ChevronRight size={14} className="text-[var(--icon)]" />
            <span className="max-w-[260px] truncate px-2 py-1 font-semibold text-[var(--text-title)]">{conjunto.name}</span>
          </>)}
          {linkTrilha && (
            <a
              href={linkTrilha}
              target="_blank" rel="noreferrer"
              className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-[#4a8fd4] hover:bg-[#4a8fd4]/10"
            >
              Abrir na Meta <ExternalLink size={12} />
            </a>
          )}
        </nav>

        {erro && <div className="lc-card px-4 py-3 text-sm text-[#e0584f]">{erro}</div>}

        {/* Visão geral */}
        {visao && (
          <div className={cn("grid gap-3", !detalhe && "lg:grid-cols-[minmax(0,1fr)_260px]")}>
            <div className="space-y-3 min-w-0">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Kpi rotulo="Gasto" valor={brl(visao.t.gasto)} dica={(conjunto && rotuloOrcamentoTexto(conjunto.daily_budget, conjunto.lifetime_budget)) || (campanha ? rotuloOrcamentoTexto(campanha.daily_budget, campanha.total_budget) : undefined) || undefined} />
                <Kpi rotulo="Resultados" valor={inteiro(visao.t.resultados)} dica={visao.t.leads ? `${inteiro(visao.t.leads)} leads` : undefined} />
                <Kpi rotulo="Custo por resultado" valor={custo(visao.t.cpr)} />
                <Kpi rotulo="CTR" valor={pct(visao.t.ctr)} dica={visao.t.cpm != null ? `CPM ${custo(visao.t.cpm)}` : undefined} />
              </div>
              <div className="lc-card px-4 pb-2 pt-3">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="font-semibold uppercase tracking-wide text-[var(--icon)]">Últimos 14 dias</span>
                  <span className="flex items-center gap-3 text-[var(--icon)]">
                    <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-sm bg-[#4a8fd4]/60" />Gasto</span>
                    <span className="flex items-center gap-1"><span className="h-0.5 w-3 rounded bg-[#8fefff]" />Resultados</span>
                  </span>
                </div>
                <Grafico serie={visao.serie} />
              </div>
            </div>
            <div className="lc-card px-4 py-3.5">
              <p className="mb-3 text-[11px] font-semibold uppercase tracking-wide text-[var(--icon)]">Funil do mês</p>
              <Funil t={visao.t} />
            </div>
          </div>
        )}

        {/* Níveis */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 rounded-2xl p-1" style={{ background: "var(--glass-bg-soft)", border: "1px solid var(--glass-border)" }}>
            {([
              ["campanhas", "Campanhas", Megaphone, campanhaSel ? 1 : campanhas.length],
              ["conjuntos", "Conjuntos", Users, conjuntos.length],
              ["anuncios", "Anúncios", Layers, anuncios.length],
            ] as const).map(([id, rotulo, Icone, n]) => (
              <button
                key={id}
                onClick={() => setNivel(id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-medium transition-colors",
                  nivel === id ? "bg-[var(--segment-active-bg)] text-[var(--text-title)]" : "text-[var(--icon)] hover:text-[var(--text-title)]",
                )}
                style={nivel === id ? { boxShadow: "var(--segment-active-shadow)" } : undefined}
              >
                <Icone size={14} />{rotulo}
                <span className="text-[11px] opacity-60">{n}</span>
              </button>
            ))}
          </div>
          <button
            onClick={() => setSoAtivos(v => !v)}
            className={cn("ml-auto rounded-xl px-3 py-1.5 text-xs font-medium transition-colors", soAtivos ? "bg-[#4a8fd4]/15 text-[#4a8fd4]" : "text-[var(--icon)] hover:bg-[var(--hover)]")}
          >
            {soAtivos ? "Só ativos ou com gasto" : "Mostrando todos"}
          </button>
        </div>

        {carregando && !dados && <div className="lc-card h-40 animate-pulse" />}

        {semNivelAnuncio && nivel !== "campanhas" && (
          <div className="lc-card px-4 py-6 text-center text-sm text-[var(--icon)]">
            Os conjuntos e anúncios desta conta aparecem depois da próxima sincronização.
            <button onClick={sincronizar} disabled={syncing} className="ml-2 font-medium text-[#4a8fd4] hover:underline disabled:opacity-50">Sincronizar agora</button>
          </div>
        )}

        {dados && calc && nivel === "campanhas" && (
          <Tabela
            vazio="Nenhuma campanha neste mês."
            linhas={(campanhaSel ? campanhas.filter(c => c.id === campanhaSel) : campanhas).map(c => ({
              id: c.id,
              nome: c.name,
              sub: OBJETIVO[c.objective ?? ""] ?? c.objective ?? "",
              status: <Status status={c.status} />,
              orcamento: rotuloOrcamentoTexto(c.daily_budget, c.total_budget),
              t: calc.porCampanha.get(c.id) ?? VAZIO,
              thumb: c.thumbnail_url,
              selecionado: detalhe?.tipo === "campanha" && detalhe.id === c.id,
              abrir: () => abrirCampanha(c.id),
              detalhar: () => setDetalhe({ tipo: "campanha", id: c.id }),
            }))}
          />
        )}

        {dados && calc && nivel === "conjuntos" && !semNivelAnuncio && (
          <Tabela
            vazio={campanhaSel ? "Esta campanha não tem conjuntos sincronizados." : "Nenhum conjunto encontrado."}
            linhas={conjuntos.map(c => ({
              id: c.id,
              nome: c.name,
              sub: [!campanhaSel ? dados.campanhas.find(x => x.id === c.campaign_id)?.name : null, c.publico].filter(Boolean).join(" · "),
              status: <Status effective={c.effective_status} status={c.status} />,
              orcamento: rotuloOrcamentoTexto(c.daily_budget, c.lifetime_budget) || (campanha ? "Da campanha" : "—"),
              t: calc.porConjunto.get(c.id) ?? VAZIO,
              selecionado: detalhe?.tipo === "conjunto" && detalhe.id === c.id,
              abrir: () => abrirConjunto(c),
              detalhar: () => setDetalhe({ tipo: "conjunto", id: c.id }),
            }))}
          />
        )}

        {dados && calc && nivel === "anuncios" && !semNivelAnuncio && (
          anuncios.length === 0 ? (
            <div className="lc-card px-4 py-8 text-center text-sm text-[var(--icon)]">Nenhum anúncio encontrado.</div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-4">
              {anuncios.map(a => {
                const t = calc.porAnuncio.get(a.id) ?? VAZIO;
                const sel = detalhe?.tipo === "anuncio" && detalhe.id === a.id;
                return (
                  <button
                    key={a.id}
                    onClick={() => setDetalhe({ tipo: "anuncio", id: a.id })}
                    className={cn("lc-card group overflow-hidden text-left transition-transform hover:-translate-y-0.5", sel && "ring-2 ring-[#4a8fd4]")}
                  >
                    <Miniatura src={a.thumbnail_url} formato={a.formato} className="aspect-[4/5] w-full" />
                    <div className="space-y-1.5 px-3 py-2.5">
                      <p className="truncate text-[13px] font-medium text-[var(--text-title)]" title={a.name}>{a.name}</p>
                      <Status effective={a.effective_status} status={a.status} />
                      <div className="grid grid-cols-3 gap-1 pt-1 text-[11px]">
                        <Mini rotulo="Gasto" valor={brl(t.gasto)} />
                        <Mini rotulo="Result." valor={inteiro(t.resultados)} />
                        <Mini rotulo="Custo" valor={custo(t.cpr)} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )
        )}
      </section>

      {/* ── Detalhe ────────────────────────────────────────────────────── */}
      {detalhe && dados && calc && (
        <PainelDetalhe
          detalhe={detalhe}
          dados={dados}
          calc={calc}
          until={until}
          adAccountId={conta?.account_id ?? null}
          onFechar={() => setDetalhe(null)}
          onAbrirCampanha={abrirCampanha}
          onAbrirConjunto={abrirConjunto}
        />
      )}
    </div>
  );
}

function iniciais(nome: string): string {
  const palavras = nome.replace(/[^0-9A-Za-zÀ-ÿ ]/g, " ").split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return "?";
  if (palavras.length === 1) return palavras[0].slice(0, 2).toUpperCase();
  return (palavras[0][0] + palavras[1][0]).toUpperCase();
}

const OBJETIVO: Record<string, string> = {
  leads: "Cadastros", conversoes: "Conversões", alcance: "Alcance", trafego: "Tráfego",
  engajamento: "Engajamento", vendas: "Vendas", outro: "Outro",
};

function rotuloOrcamentoTexto(diario?: number | null, total?: number | null): string {
  const o = rotuloOrcamento(diario, total);
  if (!o) return "";
  return `${brl(o.valor)}${o.tipo === "dia" ? "/dia" : " total"}`;
}

function Mini({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] text-[var(--icon)]">{rotulo}</p>
      <p className="truncate font-semibold text-[var(--text-title)]">{valor}</p>
    </div>
  );
}

// ── Tabela de campanhas e conjuntos ──────────────────────────────────────────

interface Linha {
  id: string;
  nome: string;
  sub: string;
  status: React.ReactNode;
  orcamento: string;
  t: Totais;
  thumb?: string | null;
  selecionado: boolean;
  abrir: () => void;
  detalhar: () => void;
}

function Tabela({ linhas, vazio }: { linhas: Linha[]; vazio: string }) {
  if (linhas.length === 0) return <div className="lc-card px-4 py-8 text-center text-sm text-[var(--icon)]">{vazio}</div>;
  return (
    <div className="lc-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-[var(--icon)]">
              <th className="px-4 py-2.5 font-medium">Nome</th>
              <th className="px-3 py-2.5 font-medium">Orçamento</th>
              <th className="px-3 py-2.5 text-right font-medium">Gasto</th>
              <th className="px-3 py-2.5 text-right font-medium">Resultados</th>
              <th className="px-3 py-2.5 text-right font-medium">Custo/res.</th>
              <th className="px-3 py-2.5 text-right font-medium">CTR</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {linhas.map(l => (
              <tr
                key={l.id}
                onClick={l.abrir}
                className={cn("cursor-pointer border-t transition-colors hover:bg-[var(--hover)]", l.selecionado && "bg-[var(--hover)]")}
                style={{ borderColor: "var(--border)" }}
              >
                <td className="px-4 py-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    {l.thumb !== undefined && <Miniatura src={l.thumb ?? null} className="h-9 w-9 shrink-0 rounded-lg" />}
                    <div className="min-w-0">
                      <p className="max-w-[340px] truncate font-medium text-[var(--text-title)]" title={l.nome}>{l.nome}</p>
                      <div className="flex min-w-0 items-center gap-2">
                        {l.status}
                        {l.sub && <span className="max-w-[260px] truncate text-[11px] text-[var(--icon)]">· {l.sub}</span>}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-[var(--icon)]">{l.orcamento || "—"}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium text-[var(--text-title)]">{brl(l.t.gasto)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-[var(--text-title)]">{inteiro(l.t.resultados)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-[var(--text-title)]">{custo(l.t.cpr)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-[var(--icon)]">{pct(l.t.ctr)}</td>
                <td className="px-2 py-2.5">
                  <button
                    onClick={e => { e.stopPropagation(); l.detalhar(); }}
                    title="Ver detalhes"
                    aria-label="Ver detalhes"
                    className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--icon)] hover:bg-[var(--hover)] hover:text-[var(--text-title)]"
                  >
                    <PanelRight size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Painel de detalhe ────────────────────────────────────────────────────────

interface PainelProps {
  detalhe: NonNullable<Detalhe>;
  dados: NonNullable<ReturnType<typeof useDadosConta>["dados"]>;
  calc: { porCampanha: Map<string, Totais>; porConjunto: Map<string, Totais>; porAnuncio: Map<string, Totais>; conjuntoDoAnuncio: Map<string, string | null> };
  until: string;
  adAccountId: string | null;
  onFechar: () => void;
  onAbrirCampanha: (id: string) => void;
  onAbrirConjunto: (c: ConjuntoG) => void;
}

function PainelDetalhe({ detalhe, dados, calc, until, adAccountId, onFechar, onAbrirCampanha, onAbrirConjunto }: PainelProps) {
  let titulo = "", t: Totais = VAZIO, serie: ReturnType<typeof serieDiaria> = [];
  let status: React.ReactNode = null, linhas: Array<[string, string]> = [], thumb: string | null = null;
  let formato: AnuncioG["formato"] = null, link: string | null = null, permalink: string | null = null;
  let acao: { rotulo: string; fazer: () => void } | null = null;

  const campanhaDe = (id: string | null) => dados.campanhas.find(c => c.id === id);
  const conjuntoDe = (id: string | null) => dados.conjuntos.find(c => c.id === id);

  if (detalhe.tipo === "campanha") {
    const c = campanhaDe(detalhe.id) as CampanhaG | undefined;
    if (!c) return null;
    titulo = c.name; t = calc.porCampanha.get(c.id) ?? VAZIO; thumb = c.thumbnail_url;
    serie = serieDiaria(dados.metricasCampanha.filter(r => r.campaign_id === c.id), until);
    status = <Status status={c.status} />;
    linhas = [
      ["Objetivo", OBJETIVO[c.objective ?? ""] ?? c.objective ?? "—"],
      ["Orçamento", rotuloOrcamentoTexto(c.daily_budget, c.total_budget) || "Nos conjuntos"],
      ["Conjuntos", String(dados.conjuntos.filter(x => x.campaign_id === c.id).length)],
      ["Anúncios", String(dados.anuncios.filter(x => x.campaign_id === c.id).length)],
    ];
    link = linkMeta(adAccountId, "campaigns", c.external_id);
    acao = { rotulo: "Ver conjuntos", fazer: () => onAbrirCampanha(c.id) };
  } else if (detalhe.tipo === "conjunto") {
    const c = conjuntoDe(detalhe.id);
    if (!c) return null;
    const ids = new Set(dados.anuncios.filter(a => a.adset_id === c.id).map(a => a.id));
    titulo = c.name; t = calc.porConjunto.get(c.id) ?? VAZIO;
    serie = serieDiaria(dados.metricasAnuncio.filter(r => ids.has(r.ad_id)), until);
    status = <Status effective={c.effective_status} status={c.status} />;
    linhas = [
      ["Campanha", campanhaDe(c.campaign_id)?.name ?? "—"],
      ["Orçamento", rotuloOrcamentoTexto(c.daily_budget, c.lifetime_budget) || "Da campanha"],
      ["Otimização", c.optimization_goal ? c.optimization_goal.toLowerCase().replace(/_/g, " ") : "—"],
      ["Público", c.publico ?? "—"],
      ["Anúncios", String(ids.size)],
    ];
    link = linkMeta(adAccountId, "adsets", c.external_id);
    acao = { rotulo: "Ver anúncios", fazer: () => onAbrirConjunto(c) };
  } else {
    const a = dados.anuncios.find(x => x.id === detalhe.id);
    if (!a) return null;
    titulo = a.name; t = calc.porAnuncio.get(a.id) ?? VAZIO; thumb = a.thumbnail_url; formato = a.formato;
    serie = serieDiaria(dados.metricasAnuncio.filter(r => r.ad_id === a.id), until);
    status = <Status effective={a.effective_status} status={a.status} />;
    linhas = [
      ["Campanha", campanhaDe(a.campaign_id)?.name ?? "—"],
      ["Conjunto", conjuntoDe(a.adset_id)?.name ?? "—"],
    ];
    link = linkMeta(adAccountId, "ads", a.external_id);
    permalink = a.permalink;
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40 xl:hidden" onClick={onFechar} />
      <aside className="lc-card fixed inset-x-3 bottom-3 top-24 z-50 flex flex-col overflow-hidden xl:static xl:inset-auto xl:z-auto xl:self-start">
        <div className="flex items-start gap-2 px-4 pb-2 pt-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--icon)]">{detalhe.tipo === "campanha" ? "Campanha" : detalhe.tipo === "conjunto" ? "Conjunto" : "Anúncio"}</p>
            <p className="mt-0.5 text-sm font-semibold leading-snug text-[var(--text-title)]">{titulo}</p>
            <div className="mt-1">{status}</div>
          </div>
          <button onClick={onFechar} aria-label="Fechar" className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--icon)] hover:bg-[var(--hover)]"><X size={14} /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
          {(thumb || detalhe.tipo === "anuncio") && <Miniatura src={thumb} formato={formato ?? undefined} className="aspect-[4/5] w-full rounded-xl" />}
          <div className="grid grid-cols-2 gap-2">
            <Kpi rotulo="Gasto" valor={brl(t.gasto)} />
            <Kpi rotulo="Resultados" valor={inteiro(t.resultados)} />
            <Kpi rotulo="Custo/res." valor={custo(t.cpr)} />
            <Kpi rotulo="CTR" valor={pct(t.ctr)} />
          </div>
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--icon)]">Últimos 14 dias</p>
            <Grafico serie={serie} altura={110} />
          </div>
          <dl className="space-y-2 text-[13px]">
            {linhas.map(([k, v]) => (
              <div key={k} className="flex gap-3">
                <dt className="w-24 shrink-0 text-[var(--icon)]">{k}</dt>
                <dd className="min-w-0 flex-1 break-words text-[var(--text-title)]">{v}</dd>
              </div>
            ))}
            <div className="flex gap-3">
              <dt className="w-24 shrink-0 text-[var(--icon)]">Alcance</dt>
              <dd className="text-[var(--text-title)]">{inteiro(t.alcance)} · {inteiro(t.impressoes)} impressões</dd>
            </div>
          </dl>
          <div className="flex flex-wrap gap-2">
            {acao && (
              <button onClick={acao.fazer} className="rounded-xl bg-[#4a8fd4] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">{acao.rotulo}</button>
            )}
            {link && (
              <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium text-[#4a8fd4] hover:bg-[#4a8fd4]/10">
                Abrir na Meta <ExternalLink size={12} />
              </a>
            )}
            {permalink && (
              <a href={permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--icon)] hover:bg-[var(--hover)]">
                Ver publicação <ExternalLink size={12} />
              </a>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
