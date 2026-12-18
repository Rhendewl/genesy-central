"use client";

// ─────────────────────────────────────────────────────────────────────────────
// Tráfego — Contas
//
// Um lugar só para escolher a conta (lista à esquerda). "Todas as contas" abre
// a análise do mês; uma conta abre as campanhas, e clicar numa linha entra nela:
// campanha → conjuntos → anúncios. A trilha no topo volta. O painel lateral é
// só para o anúncio.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useMemo, useState } from "react";
import { Bar, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  BarChart3, ChevronRight, ExternalLink, Film, Image as ImageIcon, Images, LayoutGrid, Plug, X,
} from "lucide-react";
import { format, endOfMonth, startOfMonth, subDays } from "date-fns";
import type { AdPlatformAccount } from "@/types";
import { cn } from "@/lib/utils";
import { privateFinancialValue, useFinancialPrivacyStore } from "@/store/financial-privacy";
import {
  linkMeta, rotuloOrcamento, serieDiaria, somar, statusMeta, totaisPor,
  type TomStatus, type Totais,
} from "@/lib/trafego-gerenciador";
import { useDadosConta, useGastoPorConta, type AnuncioG, type CampanhaG, type ConjuntoG } from "@/hooks/useGerenciadorTrafego";
import { DashboardTrafego } from "@/components/trafego/DashboardTrafego";
import { useGideonContexto } from "@/store/gideon-contexto";
import { BotaoOrcamento, ChaveStatus, useAcoesTrafego, type AlvoDeAcao } from "@/components/trafego/AcoesTrafego";

// ── Formatos ─────────────────────────────────────────────────────────────────

const brl = (v: number | null | undefined, casas = 0) =>
  v == null ? "—" : privateFinancialValue(new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: casas, minimumFractionDigits: casas }).format(v));
const inteiro = (v: number | null | undefined) => (v == null ? "—" : new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(v));
const pct = (v: number | null | undefined) => (v == null ? "—" : `${v.toFixed(2).replace(".", ",")}%`);
const custo = (v: number | null | undefined) => brl(v, v != null && v < 100 ? 2 : 0);

const TOM: Record<TomStatus, string> = { ativo: "#3fbf7f", pausado: "#d9a13b", problema: "#e0584f", encerrado: "var(--icon)" };
const VAZIO: Totais = somar([]);
const AJUDA_RESULTADO = "O que a campanha busca: cadastros, conversas no WhatsApp ou Direct, compras etc.";

const OBJETIVO: Record<string, string> = {
  leads: "Cadastros", conversoes: "Conversões", alcance: "Alcance", trafego: "Tráfego",
  engajamento: "Engajamento", vendas: "Vendas", outro: "Outro",
};

function textoOrcamento(diario?: number | null, total?: number | null): string {
  const o = rotuloOrcamento(diario, total);
  return o ? `${brl(o.valor)}${o.tipo === "dia" ? " por dia" : " no total"}` : "";
}

function iniciais(nome: string): string {
  const p = nome.replace(/[^0-9A-Za-zÀ-ÿ ]/g, " ").split(/\s+/).filter(Boolean);
  if (p.length === 0) return "?";
  return p.length === 1 ? p[0].slice(0, 2).toUpperCase() : (p[0][0] + p[1][0]).toUpperCase();
}

// ── Peças pequenas ───────────────────────────────────────────────────────────

function Status({ effective, status }: { effective?: string | null; status?: string | null }) {
  const s = statusMeta(effective, status);
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium" style={{ color: TOM[s.tom] }}>
      <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: TOM[s.tom] }} />{s.rotulo}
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

function Miniatura({ src, formato, className }: { src: string | null; formato?: AnuncioG["formato"]; className?: string }) {
  const [falhou, setFalhou] = useState(false);
  return (
    <div className={cn("relative overflow-hidden bg-[var(--glass-bg-soft)]", className)}>
      {src && !falhou ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" onError={() => setFalhou(true)} className="h-full w-full object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[var(--icon)]"><ImageIcon size={20} /></div>
      )}
      {formato && <div className="absolute left-2 top-2"><Formato formato={formato} /></div>}
    </div>
  );
}

function Numero({ rotulo, valor, ajuda }: { rotulo: string; valor: string; ajuda?: string }) {
  return (
    <div className="min-w-0" title={ajuda}>
      <p className="text-[11px] text-[var(--icon)]">{rotulo}</p>
      <p className="truncate text-lg font-semibold text-[var(--text-title)]">{valor}</p>
    </div>
  );
}

function Numeros({ t }: { t: Totais }) {
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
      <Numero rotulo="Gasto no mês" valor={brl(t.gasto)} />
      <Numero rotulo="Resultados" valor={inteiro(t.resultados)} ajuda={AJUDA_RESULTADO} />
      <Numero rotulo="Custo por resultado" valor={custo(t.cpr)} />
      <Numero rotulo="Taxa de cliques" valor={pct(t.ctr)} ajuda="Cliques no link ÷ impressões (CTR)" />
    </div>
  );
}

function Grafico({ serie, altura = 160 }: { serie: Array<{ date: string; gasto: number; resultados: number }>; altura?: number }) {
  const oculto = useFinancialPrivacyStore(s => s.valuesHidden);
  return (
    <div style={{ height: altura }}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={serie} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
          <XAxis dataKey="date" tickFormatter={d => String(d).slice(8, 10)} tick={{ fontSize: 10, fill: "var(--icon)" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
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
    { rotulo: "Viram o anúncio", valor: t.impressoes, taxa: null as string | null },
    { rotulo: "Clicaram no link", valor: t.cliques, taxa: t.ctr != null ? `${pct(t.ctr)} de quem viu` : null },
    { rotulo: "Viraram resultado", valor: t.resultados, taxa: t.conversao != null ? `${pct(t.conversao)} de quem clicou` : null },
  ];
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

function Segmento<T extends string>({ valor, opcoes, onChange }: { valor: T; opcoes: Array<[T, string, React.ReactNode?]>; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex gap-0.5 rounded-xl p-0.5" style={{ background: "var(--glass-bg-soft)", border: "1px solid var(--glass-border)" }}>
      {opcoes.map(([id, rotulo, icone]) => (
        <button
          key={id}
          onClick={() => onChange(id)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1 text-xs font-medium transition-colors",
            valor === id ? "bg-[var(--segment-active-bg)] text-[var(--text-title)]" : "text-[var(--icon)] hover:text-[var(--text-title)]",
          )}
          style={valor === id ? { boxShadow: "var(--segment-active-shadow)" } : undefined}
        >
          {icone}{rotulo}
        </button>
      ))}
    </div>
  );
}

// ── Tela ─────────────────────────────────────────────────────────────────────

interface Props {
  accounts: AdPlatformAccount[];
  /** null = todas as contas */
  selectedAccountId: string | null;
  onSelectAccount: (id: string | null) => void;
  year: number;
  month: number;
  revision: number;
  onSync: () => void;
  syncing: boolean;
}

export function GerenciadorTrafego({ accounts, selectedAccountId, onSelectAccount, year, month, revision, onSync, syncing }: Props) {
  useFinancialPrivacyStore(s => s.valuesHidden);

  const { since, until, desde } = useMemo(() => {
    const ref = new Date(year, month - 1, 1);
    const hoje = new Date();
    const atual = year === hoje.getFullYear() && month === hoje.getMonth() + 1;
    const fim = atual ? hoje : endOfMonth(ref);
    const ini = startOfMonth(ref);
    const chart = subDays(fim, 13);
    return { since: format(ini, "yyyy-MM-dd"), until: format(fim, "yyyy-MM-dd"), desde: format(chart < ini ? chart : ini, "yyyy-MM-dd") };
  }, [year, month]);

  const contasBase = useMemo(() => [...accounts].sort((a, b) => a.account_name.localeCompare(b.account_name)), [accounts]);
  const gastoContas = useGastoPorConta(contasBase.map(c => c.id), since, until, revision);
  const contas = useMemo(
    () => [...contasBase].sort((a, b) =>
      Number(b.status === "connected") - Number(a.status === "connected") || (gastoContas[b.id] ?? 0) - (gastoContas[a.id] ?? 0)),
    [contasBase, gastoContas],
  );
  const conta = contas.find(c => c.id === selectedAccountId) ?? null;
  const totalContas = Object.values(gastoContas).reduce((s, v) => s + v, 0);

  if (contas.length === 0) {
    return (
      <div className="lc-card flex flex-col items-center gap-3 px-6 py-14 text-center">
        <Plug size={22} className="text-[var(--icon)]" />
        <p className="font-semibold text-[var(--text-title)]">Nenhuma conta de anúncios conectada</p>
        <p className="max-w-sm text-sm text-[var(--icon)]">Conecte uma conta da Meta na aba Integrações para ver campanhas, conjuntos e anúncios aqui.</p>
      </div>
    );
  }

  const itemConta = (id: string | null, nome: string, sub: string, sigla: React.ReactNode, gasto: number | null, alerta = false) => {
    const sel = (conta?.id ?? null) === id;
    return (
      <button
        key={id ?? "todas"}
        onClick={() => onSelectAccount(id)}
        className={cn("flex w-[210px] shrink-0 items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors md:w-full", sel ? "bg-[var(--segment-active-bg)]" : "hover:bg-[var(--hover)]")}
        style={sel ? { boxShadow: "var(--segment-active-shadow)" } : undefined}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-[var(--text-title)]" style={{ background: "var(--glass-bg-soft)" }}>{sigla}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-[var(--text-title)]">{nome}</span>
          <span className="block truncate text-[11px]" style={{ color: alerta ? TOM.problema : "var(--icon)" }}>{sub}</span>
        </span>
        {gasto != null && <span className="shrink-0 text-[11px] font-semibold text-[var(--text-title)]">{brl(gasto)}</span>}
      </button>
    );
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[240px_minmax(0,1fr)] md:items-stretch">
      {/* ── Contas: o único lugar para escolher a conta ────────────────── */}
      <div className="relative min-w-0 md:min-h-[480px]">
        <aside className="lc-card flex min-h-0 min-w-0 flex-col overflow-hidden md:absolute md:inset-0">
          <p className="px-4 pb-2 pt-3.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--icon)]">Contas de anúncios</p>
          <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain scrollbar-none px-2 pb-2 md:block md:flex-1 md:space-y-0.5 md:overflow-y-auto md:overflow-x-hidden">
            {itemConta(null, "Todas as contas", `${brl(totalContas)} no mês`, <LayoutGrid size={14} />, null)}
            <div className="mx-2 my-1.5 hidden h-px md:block" style={{ background: "var(--border)" }} />
            {contas.map(c => {
              const conectada = c.status === "connected";
              return itemConta(c.id, c.account_name, conectada ? c.client?.name ?? "Sem cliente" : "Desconectada", iniciais(c.account_name), gastoContas[c.id] ?? 0, !conectada);
            })}
          </div>
          <p className="hidden border-t px-4 py-2.5 text-[11px] text-[var(--icon)] md:block" style={{ borderColor: "var(--border)" }}>
            {contas.length} {contas.length === 1 ? "conta conectada" : "contas conectadas"}
          </p>
        </aside>
      </div>

      {/* ── Conteúdo ───────────────────────────────────────────────────── */}
      <section className="min-w-0">
        {conta ? (
          <ContaView key={conta.id} conta={conta} since={since} until={until} desde={desde} year={year} month={month} revision={revision} onSync={onSync} syncing={syncing} />
        ) : (
          <div className="space-y-3">
            <div className="lc-card px-5 py-4">
              <p className="text-base font-semibold text-[var(--text-title)]">Todas as contas</p>
              <p className="text-sm text-[var(--icon)]">Soma de todas as contas conectadas no mês. Escolha uma conta à esquerda para ver as campanhas dela.</p>
            </div>
            <DashboardTrafego key={revision} year={year} month={month} platformAccountId={null} />
          </div>
        )}
      </section>
    </div>
  );
}

// ── Uma conta: campanhas → conjuntos → anúncios ──────────────────────────────

interface ContaProps {
  conta: AdPlatformAccount;
  since: string;
  until: string;
  desde: string;
  year: number;
  month: number;
  revision: number;
  onSync: () => void;
  syncing: boolean;
}

type Nivel = "campanhas" | "conjuntos" | "anuncios";

function ContaView({ conta, since, until, desde, year, month, revision, onSync, syncing }: ContaProps) {
  const { dados, carregando, erro, recarregar } = useDadosConta(conta.id, desde, until, revision);
  // Pausar, ativar e orçamento: muda na Meta e recarrega o que a Meta confirmou.
  const acoes = useAcoesTrafego(conta.id, recarregar);
  const alvoCampanha = (c: CampanhaG): AlvoDeAcao => ({ nivel: "campanha", id: c.id, nome: c.name, status: c.status, orcamento: rotuloOrcamento(c.daily_budget, c.total_budget) });
  const alvoConjunto = (c: ConjuntoG): AlvoDeAcao => ({ nivel: "conjunto", id: c.id, nome: c.name, status: c.status, orcamento: rotuloOrcamento(c.daily_budget, c.lifetime_budget) });
  const alvoAnuncio = (a: AnuncioG): AlvoDeAcao => ({ nivel: "anuncio", id: a.id, nome: a.name, status: a.status, orcamento: null });
  const [modo, setModo] = useState<"campanhas" | "analise">("campanhas");
  const [campanhaSel, setCampanhaSel] = useState<string | null>(null);
  const [conjuntoSel, setConjuntoSel] = useState<string | null>(null);
  const [anuncioSel, setAnuncioSel] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"ativos" | "todos">("ativos");
  const [grafico, setGrafico] = useState(false);

  useEffect(() => { setAnuncioSel(null); }, [campanhaSel, conjuntoSel]);

  const calc = useMemo(() => {
    if (!dados) return null;
    const mc = dados.metricasCampanha.filter(r => r.date >= since);
    const ma = dados.metricasAnuncio.filter(r => r.date >= since);
    const conjuntoDoAnuncio = new Map(dados.anuncios.map(a => [a.id, a.adset_id]));
    return {
      porCampanha: totaisPor(mc, r => r.campaign_id),
      porAnuncio: totaisPor(ma, r => r.ad_id),
      porConjunto: totaisPor(ma, r => conjuntoDoAnuncio.get(r.ad_id)),
      conta: somar(mc),
    };
  }, [dados, since]);

  const campanha = dados?.campanhas.find(c => c.id === campanhaSel) ?? null;
  const conjunto = dados?.conjuntos.find(c => c.id === conjuntoSel) ?? null;
  const nivel: Nivel = conjunto ? "anuncios" : campanha ? "conjuntos" : "campanhas";
  useGideonContexto({ tela: "trafego", conta: conta.id, campanha: campanha?.id, nome: campanha ? campanha.name : conta.account_name, dias: 7 });

  const listas = useMemo(() => {
    if (!dados || !calc) return null;
    const visivel = (tot: Totais | undefined, effective?: string | null, status?: string | null) =>
      filtro === "todos" || statusMeta(effective, status).tom === "ativo" || (tot?.gasto ?? 0) > 0;
    const porGasto = <T extends { id: string }>(l: T[], m: Map<string, Totais>) =>
      [...l].sort((a, b) => (m.get(b.id)?.gasto ?? 0) - (m.get(a.id)?.gasto ?? 0));
    const conjuntosTodos = dados.conjuntos.filter(c => c.campaign_id === campanhaSel);
    const anunciosTodos = dados.anuncios.filter(a => a.adset_id === conjuntoSel);
    return {
      campanhas: porGasto(dados.campanhas.filter(c => visivel(calc.porCampanha.get(c.id), null, c.status)), calc.porCampanha),
      conjuntos: porGasto(conjuntosTodos.filter(c => visivel(calc.porConjunto.get(c.id), c.effective_status, c.status)), calc.porConjunto),
      anuncios: porGasto(anunciosTodos.filter(a => visivel(calc.porAnuncio.get(a.id), a.effective_status, a.status)), calc.porAnuncio),
      totais: { campanhas: dados.campanhas.length, conjuntos: conjuntosTodos.length, anuncios: anunciosTodos.length } as Record<Nivel, number>,
    };
  }, [dados, calc, campanhaSel, conjuntoSel, filtro]);

  // Resumo do nível aberto
  const resumo = useMemo(() => {
    if (!dados || !calc) return null;
    if (conjunto) {
      const ids = new Set(dados.anuncios.filter(a => a.adset_id === conjunto.id).map(a => a.id));
      return {
        tipo: "Conjunto de anúncios", nome: conjunto.name,
        status: <Status effective={conjunto.effective_status} status={conjunto.status} />,
        detalhes: [textoOrcamento(conjunto.daily_budget, conjunto.lifetime_budget) || "Orçamento definido na campanha", conjunto.publico].filter(Boolean) as string[],
        t: calc.porConjunto.get(conjunto.id) ?? VAZIO,
        serie: serieDiaria(dados.metricasAnuncio.filter(r => ids.has(r.ad_id)), until),
        link: linkMeta(conta.account_id, "adsets", conjunto.external_id),
        alvo: alvoConjunto(conjunto) as AlvoDeAcao | null,
      };
    }
    if (campanha) {
      return {
        tipo: "Campanha", nome: campanha.name,
        status: <Status status={campanha.status} />,
        detalhes: [OBJETIVO[campanha.objective ?? ""] ?? campanha.objective, textoOrcamento(campanha.daily_budget, campanha.total_budget) || "Orçamento definido nos conjuntos"].filter(Boolean) as string[],
        t: calc.porCampanha.get(campanha.id) ?? VAZIO,
        serie: serieDiaria(dados.metricasCampanha.filter(r => r.campaign_id === campanha.id), until),
        link: linkMeta(conta.account_id, "campaigns", campanha.external_id),
        alvo: alvoCampanha(campanha) as AlvoDeAcao | null,
      };
    }
    return {
      tipo: "Conta de anúncios", nome: conta.account_name,
      status: null,
      detalhes: [conta.client?.name ? `Cliente: ${conta.client.name}` : "Sem cliente vinculado"],
      t: calc.conta,
      serie: serieDiaria(dados.metricasCampanha, until),
      link: linkMeta(conta.account_id, "campaigns"),
      alvo: null as AlvoDeAcao | null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados, calc, campanha, conjunto, conta, until]);

  const semNivelAnuncio = !!dados && dados.campanhas.length > 0 && dados.conjuntos.length === 0 && dados.anuncios.length === 0;
  const anuncio = anuncioSel ? dados?.anuncios.find(a => a.id === anuncioSel) ?? null : null;
  const voltarConta = () => { setCampanhaSel(null); setConjuntoSel(null); };

  return (
    <div className="space-y-4">
      {/* Trilha */}
      <nav className="flex min-w-0 flex-wrap items-center gap-0.5 text-sm">
        <button onClick={voltarConta} className={cn("max-w-[220px] truncate rounded-lg px-2 py-1 hover:bg-[var(--hover)]", nivel === "campanhas" ? "font-semibold text-[var(--text-title)]" : "text-[var(--icon)]")}>
          {conta.account_name}
        </button>
        {campanha && (<>
          <ChevronRight size={14} className="shrink-0 text-[var(--icon)]" />
          <button onClick={() => setConjuntoSel(null)} className={cn("max-w-[260px] truncate rounded-lg px-2 py-1 hover:bg-[var(--hover)]", nivel === "conjuntos" ? "font-semibold text-[var(--text-title)]" : "text-[var(--icon)]")}>
            {campanha.name}
          </button>
        </>)}
        {conjunto && (<>
          <ChevronRight size={14} className="shrink-0 text-[var(--icon)]" />
          <span className="max-w-[260px] truncate px-2 py-1 font-semibold text-[var(--text-title)]">{conjunto.name}</span>
        </>)}
        {nivel === "campanhas" && (
          <div className="ml-auto">
            <Segmento valor={modo} onChange={setModo} opcoes={[["campanhas", "Campanhas", <LayoutGrid key="c" size={13} />], ["analise", "Análise", <BarChart3 key="a" size={13} />]]} />
          </div>
        )}
      </nav>

      {erro && <div className="lc-card px-4 py-3 text-sm text-[#e0584f]">{erro}</div>}

      {modo === "analise" && nivel === "campanhas" ? (
        <DashboardTrafego key={revision} year={year} month={month} platformAccountId={conta.id} />
      ) : (<>
        {carregando && !dados && <div className="lc-card h-32 animate-pulse" />}

        {/* Resumo do nível aberto */}
        {resumo && (
          <div className="lc-card space-y-4 px-5 py-4">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-[11px] uppercase tracking-wide text-[var(--icon)]">{resumo.tipo}</p>
                <p className="truncate text-base font-semibold text-[var(--text-title)]" title={resumo.nome}>{resumo.nome}</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--icon)]">
                  {resumo.status}
                  {resumo.detalhes.map((d, i) => <span key={d}>{resumo.status || i > 0 ? "· " : ""}{d}</span>)}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                {resumo.alvo && (<>
                  <span className="mr-1"><ChaveStatus alvo={resumo.alvo} onPedir={acoes.pedirStatus} ocupado={acoes.ocupado === resumo.alvo.id} comRotulo /></span>
                  <BotaoOrcamento alvo={resumo.alvo} onPedir={acoes.pedirOrcamento} comRotulo />
                </>)}
                <button
                  onClick={() => setGrafico(v => !v)}
                  className={cn("inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium", grafico ? "bg-[#4a8fd4]/15 text-[#4a8fd4]" : "text-[var(--icon)] hover:bg-[var(--hover)]")}
                >
                  <BarChart3 size={13} />{grafico ? "Esconder gráfico" : "Ver gráfico"}
                </button>
                {resumo.link && (
                  <a href={resumo.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#4a8fd4] hover:bg-[#4a8fd4]/10">
                    Abrir na Meta <ExternalLink size={12} />
                  </a>
                )}
              </div>
            </div>
            <Numeros t={resumo.t} />
            {grafico && (
              <div className="grid gap-4 border-t pt-4 lg:grid-cols-[minmax(0,1fr)_240px]" style={{ borderColor: "var(--border)" }}>
                <div>
                  <p className="mb-1 text-[11px] text-[var(--icon)]">Últimos 14 dias · barras = gasto, linha = resultados</p>
                  <Grafico serie={resumo.serie} />
                </div>
                <Funil t={resumo.t} />
              </div>
            )}
          </div>
        )}

        {semNivelAnuncio && nivel !== "campanhas" && (
          <div className="lc-card px-4 py-6 text-center text-sm text-[var(--icon)]">
            Os conjuntos e anúncios desta conta aparecem depois da próxima sincronização.
            <button onClick={onSync} disabled={syncing} className="ml-2 font-medium text-[#4a8fd4] hover:underline disabled:opacity-50">Sincronizar agora</button>
          </div>
        )}

        {/* Lista do nível */}
        {listas && calc && !(semNivelAnuncio && nivel !== "campanhas") && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="text-sm font-semibold text-[var(--text-title)]">
                {nivel === "campanhas" ? "Campanhas" : nivel === "conjuntos" ? "Conjuntos de anúncios" : "Anúncios"}
                <span className="ml-1.5 font-normal text-[var(--icon)]">
                  {listas[nivel].length}{filtro === "ativos" && listas.totais[nivel] > listas[nivel].length ? ` de ${listas.totais[nivel]}` : ""}
                </span>
              </p>
              <p className="text-xs text-[var(--icon)]">{nivel === "anuncios" ? "Clique num anúncio para ver os detalhes" : "Clique numa linha para abrir"}</p>
              <div className="ml-auto" title="Ativos: em veiculação ou com gasto no mês">
                <Segmento valor={filtro} onChange={setFiltro} opcoes={[["ativos", "Ativos"], ["todos", "Todos"]]} />
              </div>
            </div>

            {listas[nivel].length === 0 ? (
              <div className="lc-card px-4 py-8 text-center text-sm text-[var(--icon)]">
                {listas.totais[nivel] > 0 ? (
                  <>Nada ativo aqui neste mês. <button onClick={() => setFiltro("todos")} className="font-medium text-[#4a8fd4] hover:underline">Ver todos ({listas.totais[nivel]})</button></>
                ) : nivel === "campanhas" ? "Nenhuma campanha nesta conta." : nivel === "conjuntos" ? "Esta campanha não tem conjuntos sincronizados." : "Este conjunto não tem anúncios sincronizados."}
              </div>
            ) : nivel === "anuncios" ? (
              <div className={cn("grid gap-4", anuncio && "xl:grid-cols-[minmax(0,1fr)_300px]")}>
                <div className={cn("grid grid-cols-2 content-start items-start gap-3 self-start sm:grid-cols-3", !anuncio && "xl:grid-cols-4")}>
                  {listas.anuncios.map(a => {
                    const t = calc.porAnuncio.get(a.id) ?? VAZIO;
                    return (
                      <div key={a.id} role="button" tabIndex={0} onClick={() => setAnuncioSel(a.id)} onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setAnuncioSel(a.id); } }} className={cn("lc-card cursor-pointer overflow-hidden text-left transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4a8fd4]", anuncioSel === a.id && "ring-2 ring-[#4a8fd4]")}>
                        <Miniatura src={a.thumbnail_url} formato={a.formato} className="aspect-[4/5] w-full" />
                        <div className="space-y-1.5 px-3 py-2.5">
                          <p className="truncate text-[13px] font-medium text-[var(--text-title)]" title={a.name}>{a.name}</p>
                          <div className="flex items-center justify-between gap-2">
                            <Status effective={a.effective_status} status={a.status} />
                            <ChaveStatus alvo={alvoAnuncio(a)} onPedir={acoes.pedirStatus} ocupado={acoes.ocupado === a.id} />
                          </div>
                          <div className="grid grid-cols-3 gap-1 pt-1 text-[11px]">
                            <MiniNum rotulo="Gasto" valor={brl(t.gasto)} />
                            <MiniNum rotulo="Resultados" valor={inteiro(t.resultados)} />
                            <MiniNum rotulo="Custo" valor={custo(t.cpr)} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {anuncio && dados && (
                  <PainelAnuncio
                    anuncio={anuncio}
                    t={calc.porAnuncio.get(anuncio.id) ?? VAZIO}
                    serie={serieDiaria(dados.metricasAnuncio.filter(r => r.ad_id === anuncio.id), until)}
                    link={linkMeta(conta.account_id, "ads", anuncio.external_id)}
                    onFechar={() => setAnuncioSel(null)}
                    acao={<ChaveStatus alvo={alvoAnuncio(anuncio)} onPedir={acoes.pedirStatus} ocupado={acoes.ocupado === anuncio.id} comRotulo />}
                  />
                )}
              </div>
            ) : nivel === "campanhas" ? (
              <Tabela
                linhas={listas.campanhas.map(c => ({
                  id: c.id, nome: c.name, thumb: c.thumbnail_url,
                  sub: OBJETIVO[c.objective ?? ""] ?? c.objective ?? "",
                  status: <Status status={c.status} />,
                  orcamento: textoOrcamento(c.daily_budget, c.total_budget) || "Nos conjuntos",
                  t: calc.porCampanha.get(c.id) ?? VAZIO,
                  chave: <ChaveStatus alvo={alvoCampanha(c)} onPedir={acoes.pedirStatus} ocupado={acoes.ocupado === c.id} />,
                  editar: <BotaoOrcamento alvo={alvoCampanha(c)} onPedir={acoes.pedirOrcamento} />,
                  abrir: () => { setCampanhaSel(c.id); setConjuntoSel(null); },
                }))}
              />
            ) : (
              <Tabela
                linhas={listas.conjuntos.map(c => ({
                  id: c.id, nome: c.name,
                  sub: c.publico ?? "",
                  status: <Status effective={c.effective_status} status={c.status} />,
                  orcamento: textoOrcamento(c.daily_budget, c.lifetime_budget) || "Da campanha",
                  t: calc.porConjunto.get(c.id) ?? VAZIO,
                  chave: <ChaveStatus alvo={alvoConjunto(c)} onPedir={acoes.pedirStatus} ocupado={acoes.ocupado === c.id} />,
                  editar: <BotaoOrcamento alvo={alvoConjunto(c)} onPedir={acoes.pedirOrcamento} />,
                  abrir: () => setConjuntoSel(c.id),
                }))}
              />
            )}
          </div>
        )}
      </>)}
      {acoes.modal}
    </div>
  );
}

function MiniNum({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] text-[var(--icon)]">{rotulo}</p>
      <p className="truncate font-semibold text-[var(--text-title)]">{valor}</p>
    </div>
  );
}

// ── Tabela: clicar na linha entra nela ───────────────────────────────────────

interface Linha {
  id: string;
  nome: string;
  sub: string;
  status: React.ReactNode;
  orcamento: string;
  t: Totais;
  thumb?: string | null;
  /** Chave de ligado e pausado, e o lápis do orçamento. */
  chave: React.ReactNode;
  editar: React.ReactNode;
  abrir: () => void;
}

function Tabela({ linhas }: { linhas: Linha[] }) {
  return (
    <div className="lc-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] text-sm">
          <thead>
            <tr className="text-left text-[11px] text-[var(--icon)]">
              <th className="w-12 py-2.5 pl-4 font-medium"><span className="sr-only">Ligado ou pausado</span></th>
              <th className="px-3 py-2.5 font-medium">Nome</th>
              <th className="px-3 py-2.5 font-medium">Orçamento</th>
              <th className="px-3 py-2.5 text-right font-medium">Gasto no mês</th>
              <th className="px-3 py-2.5 text-right font-medium" title={AJUDA_RESULTADO}>Resultados</th>
              <th className="px-3 py-2.5 text-right font-medium">Custo por resultado</th>
              <th className="px-3 py-2.5 text-right font-medium" title="Cliques no link ÷ impressões (CTR)">Taxa de cliques</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {linhas.map(l => (
              <tr key={l.id} onClick={l.abrir} className="group cursor-pointer border-t transition-colors hover:bg-[var(--hover)]" style={{ borderColor: "var(--border)" }}>
                <td className="py-2.5 pl-4 align-middle">{l.chave}</td>
                <td className="px-3 py-2.5">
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
                <td className="whitespace-nowrap px-3 py-2.5 text-[var(--icon)]"><span className="inline-flex items-center gap-1">{l.orcamento}{l.editar}</span></td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium text-[var(--text-title)]">{brl(l.t.gasto)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-[var(--text-title)]">{inteiro(l.t.resultados)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-[var(--text-title)]">{custo(l.t.cpr)}</td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right text-[var(--icon)]">{pct(l.t.ctr)}</td>
                <td className="pr-3 text-[var(--icon)] group-hover:text-[var(--text-title)]"><ChevronRight size={16} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Painel do anúncio ────────────────────────────────────────────────────────

function PainelAnuncio({ anuncio, t, serie, link, onFechar, acao }: {
  anuncio: AnuncioG; t: Totais; serie: ReturnType<typeof serieDiaria>; link: string | null; onFechar: () => void; acao?: React.ReactNode;
}) {
  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40 xl:hidden" onClick={onFechar} />
      <aside className="lc-card fixed inset-x-3 bottom-3 top-24 z-50 flex flex-col overflow-hidden xl:static xl:inset-auto xl:z-auto xl:self-start">
        <div className="flex items-start gap-2 px-4 pb-2 pt-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] uppercase tracking-wide text-[var(--icon)]">Anúncio</p>
            <p className="mt-0.5 text-sm font-semibold leading-snug text-[var(--text-title)]">{anuncio.name}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5"><Status effective={anuncio.effective_status} status={anuncio.status} />{acao}</div>
          </div>
          <button onClick={onFechar} aria-label="Fechar" className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--icon)] hover:bg-[var(--hover)]"><X size={14} /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
          <Miniatura src={anuncio.thumbnail_url} formato={anuncio.formato} className="aspect-[4/5] w-full rounded-xl" />
          <div className="grid grid-cols-2 gap-3">
            <Numero rotulo="Gasto no mês" valor={brl(t.gasto)} />
            <Numero rotulo="Resultados" valor={inteiro(t.resultados)} ajuda={AJUDA_RESULTADO} />
            <Numero rotulo="Custo por resultado" valor={custo(t.cpr)} />
            <Numero rotulo="Taxa de cliques" valor={pct(t.ctr)} />
          </div>
          <div>
            <p className="mb-1 text-[11px] text-[var(--icon)]">Últimos 14 dias</p>
            <Grafico serie={serie} altura={110} />
          </div>
          <p className="text-[13px] text-[var(--icon)]">{inteiro(t.alcance)} pessoas alcançadas · {inteiro(t.impressoes)} impressões</p>
          <div className="flex flex-wrap gap-2">
            {link && (
              <a href={link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium text-[#4a8fd4] hover:bg-[#4a8fd4]/10">
                Abrir na Meta <ExternalLink size={12} />
              </a>
            )}
            {anuncio.permalink && (
              <a href={anuncio.permalink} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--icon)] hover:bg-[var(--hover)]">
                Ver publicação <ExternalLink size={12} />
              </a>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
