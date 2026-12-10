"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useSegmentIndicator } from "@/components/ui/useSegmentIndicator";
import { addMonths, eachDayOfInterval, eachMonthOfInterval, format, parseISO, startOfMonth, subDays } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  ClipboardCheck,
  Copy,
  ExternalLink,
  FileInput,
  Lock,
  Pause,
  Play,
  HandCoins,
  Megaphone,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
  TrendingUp,
  UsersRound,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { MarketingEmptyState, MarketingSkeleton } from "@/components/marketing/MarketingUI";
import { VgvCommercialReportGenerator } from "@/components/marketing/VgvCommercialReportGenerator";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { Avatar, ClientPicker, SearchPicker, type PickerItem } from "@/components/ui/SearchPicker";
import { ChipToggle, FormField, FormSection, NumberStepper, PercentInput, Segmented, ToggleRow } from "@/components/ui/FormControls";
import { FinancialPrivacyButton } from "@/components/ui/FinancialPrivacyButton";
import { getMarketingVgvPeriodRange, type MarketingVgvPeriodMode } from "@/lib/marketing/vgv-period";
import { calculateCampaignRows, calculateSaleCommissions, calculateVgvCustomMetrics, calculateVgvIntelligence, relateCampaignPerformanceToSales } from "@/lib/marketing/vgv-intelligence";
import { privateFinancialValue, useFinancialPrivacyStore } from "@/store/financial-privacy";
import { useAgencyClients } from "@/hooks/useAgencyClients";
import { cn } from "@/lib/utils";
import { CamposVendaPainel } from "@/components/inteligencia/CamposVendaPainel";
import { CAMPOS_INTELIGENCIA_VAZIOS, type CamposInteligenciaVenda } from "@/lib/inteligencia/campos-venda";
import type { MarketingVgvCampaignPerformance, MarketingVgvCustomField, MarketingVgvForm, MarketingVgvSale, MarketingVgvSaleInput } from "@/types/marketing";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const compactCurrency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});
const formatCurrency = (value: number) => privateFinancialValue(currency.format(value));
const formatCompactCurrency = (value: number) => privateFinancialValue(compactCurrency.format(value));
const tooltipStyle = {
  background: "var(--chart-tooltip-bg)",
  border: "1px solid var(--chart-tooltip-border)",
  borderRadius: 12,
  color: "var(--chart-tooltip-text)",
  boxShadow: "0 14px 38px rgba(0,0,0,.24)",
};
const axisTick = { fill: "var(--text-body)", fontSize: 11 };
const normalizeCampaignName = (value: string | null | undefined) => String(value ?? "").trim().toLocaleLowerCase("pt-BR");

const PERIOD_OPTIONS: { value: MarketingVgvPeriodMode; label: string }[] = [
  { value: "month", label: "Mês" },
  { value: "3m", label: "3 meses" },
  { value: "6m", label: "6 meses" },
  { value: "12m", label: "12 meses" },
  { value: "year", label: "Outro Ano" },
];

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? "Não foi possível concluir a operação");
  return body;
}

export default function MarketingVgvPage() {
  return <MarketingVgvModule />;
}

export function MarketingVgvModule({ embedded = false }: { embedded?: boolean }) {
  const { assignableClients } = useAgencyClients();
  const valuesHidden = useFinancialPrivacyStore((state) => state.valuesHidden);
  void valuesHidden;
  const [period, setPeriod] = useState(startOfMonth(new Date()));
  const [periodMode, setPeriodMode] = useState<MarketingVgvPeriodMode>("month");
  const [sales, setSales] = useState<MarketingVgvSale[]>([]);
  const [performance, setPerformance] = useState<MarketingVgvCampaignPerformance[]>([]);
  const [registeredCampaigns, setRegisteredCampaigns] = useState<MarketingVgvCampaignPerformance[]>([]);
  const [forms, setForms] = useState<MarketingVgvForm[]>([]);
  const [activeView, setActiveView] = useState<"overview" | "sales" | "campaigns" | "forms">("overview");
  const viewSeg = useSegmentIndicator({ background: "var(--segment-active-bg)" });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSale, setEditingSale] = useState<MarketingVgvSale | null>(null);
  const [editingPerformance, setEditingPerformance] = useState<MarketingVgvCampaignPerformance | null>(null);
  const [selectedClientId, setSelectedClientId] = useState("all");
  const [selectedCampaignName, setSelectedCampaignName] = useState("all");
  const [performanceDialogOpen, setPerformanceDialogOpen] = useState(false);
  const [formDialogOpen, setFormDialogOpen] = useState(false);
  const [editingForm, setEditingForm] = useState<MarketingVgvForm | null>(null);
  const range = useMemo(() => getMarketingVgvPeriodRange(periodMode, period), [period, periodMode]);
  const rangeStart = format(range.start, "yyyy-MM-dd");
  const rangeEnd = format(range.end, "yyyy-MM-dd");
  const periodSelectorLabel = useMemo(() => {
    if (periodMode === "month") return format(period, "MMMM", { locale: ptBR });
    if (periodMode === "year") return format(period, "yyyy");
    return `${format(range.start, "MMM/yy", { locale: ptBR })} — ${format(addMonths(range.end, -1), "MMM/yy", { locale: ptBR })}`;
  }, [period, periodMode, range.end, range.start]);
  const reportUntil = format(subDays(range.end, 1), "yyyy-MM-dd");

  const loadSales = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ start: rangeStart, end: rangeEnd });
      const [salesData, performanceData, registeredCampaignData, formsData] = await Promise.all([
        request<{ sales: MarketingVgvSale[] }>(`/api/marketing/vgv?${params}`),
        request<{ performance: MarketingVgvCampaignPerformance[] }>(`/api/marketing/vgv/performance?${params}`),
        request<{ performance: MarketingVgvCampaignPerformance[] }>("/api/marketing/vgv/performance?all=true"),
        request<{ forms: MarketingVgvForm[] }>("/api/marketing/vgv/forms"),
      ]);
      setSales(salesData.sales);
      setPerformance(performanceData.performance);
      setRegisteredCampaigns(registeredCampaignData.performance);
      setForms(formsData.forms);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Erro ao carregar as vendas");
    } finally {
      setIsLoading(false);
    }
  }, [rangeEnd, rangeStart]);

  useEffect(() => { void loadSales(); }, [loadSales]);

  const registeredCampaignOptions = useMemo(() => {
    const rows = selectedClientId === "all" ? registeredCampaigns : registeredCampaigns.filter((row) => row.agency_client_id === selectedClientId);
    const names = new Map<string, string>();
    rows.forEach((row) => names.set(normalizeCampaignName(row.campaign_name), row.campaign_name));
    return Array.from(names.values()).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [registeredCampaigns, selectedClientId]);
  useEffect(() => { setSelectedCampaignName("all"); }, [selectedClientId]);
  const campaignPickerItems = useMemo<PickerItem[]>(() => registeredCampaignOptions.map((name) => {
    const rows = registeredCampaigns.filter((row) => normalizeCampaignName(row.campaign_name) === normalizeCampaignName(name) && (selectedClientId === "all" || row.agency_client_id === selectedClientId));
    const clientNames = Array.from(new Set(rows.map((row) => row.client_name)));
    const leads = rows.reduce((sum, row) => sum + row.leads, 0);
    return { id: name, label: name, description: [selectedClientId === "all" ? clientNames.join(", ") : rows[0]?.development_name, `${leads} lead${leads === 1 ? "" : "s"}`].filter(Boolean).join(" · ") };
  }), [registeredCampaignOptions, registeredCampaigns, selectedClientId]);
  const brokerSuggestions = useMemo(() => Array.from(new Set(sales.map((sale) => sale.broker_name).filter(Boolean))).sort((a, b) => a.localeCompare(b, "pt-BR")), [sales]);

  const analysisSales = useMemo(() => sales.filter((sale) => (selectedClientId === "all" || sale.agency_client_id === selectedClientId) && (selectedCampaignName === "all" || normalizeCampaignName(sale.campaign_name) === normalizeCampaignName(selectedCampaignName))), [sales, selectedCampaignName, selectedClientId]);
  const analysisPerformance = useMemo(() => {
    const clientManual = selectedClientId === "all" ? registeredCampaigns : registeredCampaigns.filter((row) => row.agency_client_id === selectedClientId);
    if (selectedCampaignName !== "all") {
      return clientManual.filter((row) => normalizeCampaignName(row.campaign_name) === normalizeCampaignName(selectedCampaignName));
    }
    return relateCampaignPerformanceToSales(clientManual, performance, analysisSales);
  }, [analysisSales, performance, registeredCampaigns, selectedCampaignName, selectedClientId]);
  const metrics = useMemo(() => calculateVgvIntelligence(analysisSales, analysisPerformance), [analysisPerformance, analysisSales]);
  const campaignRows = useMemo(() => calculateCampaignRows(analysisSales, analysisPerformance), [analysisPerformance, analysisSales]);
  const customMetrics = useMemo(() => calculateVgvCustomMetrics(forms, analysisSales), [analysisSales, forms]);

  const evolutionData = useMemo(() => {
    const totals = new Map<string, number>();
    if (periodMode === "month") {
      for (const sale of analysisSales) totals.set(sale.sale_date, (totals.get(sale.sale_date) ?? 0) + sale.sale_value);
      return eachDayOfInterval({ start: range.start, end: subDays(range.end, 1) }).map((day) => {
        const key = format(day, "yyyy-MM-dd");
        return { date: format(day, "dd"), value: totals.get(key) ?? 0 };
      });
    }

    for (const sale of analysisSales) {
      const key = sale.sale_date.slice(0, 7);
      totals.set(key, (totals.get(key) ?? 0) + sale.sale_value);
    }
    return eachMonthOfInterval({ start: range.start, end: addMonths(range.end, -1) }).map((date) => {
      const key = format(date, "yyyy-MM");
      return {
        date: format(date, periodMode === "year" ? "MMM" : "MMM/yy", { locale: ptBR }),
        value: totals.get(key) ?? 0,
      };
    });
  }, [analysisSales, periodMode, range.end, range.start]);

  const brokerData = useMemo(() => {
    const totals = new Map<string, number>();
    for (const sale of analysisSales) totals.set(sale.broker_name, (totals.get(sale.broker_name) ?? 0) + sale.sale_value);
    return Array.from(totals, ([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
  }, [analysisSales]);

  async function deleteSale(sale: MarketingVgvSale) {
    if (!window.confirm(`Apagar a venda atribuída a ${sale.client_name}?`)) return;
    try {
      await request(`/api/marketing/vgv/${sale.id}`, { method: "DELETE" });
      setSales((items) => items.filter((item) => item.id !== sale.id));
      toast.success("Venda apagada");
    } catch (deleteError) {
      toast.error(deleteError instanceof Error ? deleteError.message : "Erro ao apagar a venda");
    }
  }

  async function deleteCampaign(campaign: MarketingVgvCampaignPerformance) {
    if (!window.confirm(`Excluir a campanha "${campaign.campaign_name}"? As vendas já registradas serão preservadas, mas este investimento e os leads deixarão de entrar nas métricas.`)) return;
    try {
      await request(`/api/marketing/vgv/performance/${campaign.id}`, { method: "DELETE" });
      setPerformance((items) => items.filter((item) => item.id !== campaign.id));
      setRegisteredCampaigns((items) => items.filter((item) => item.id !== campaign.id));
      if (selectedCampaignName !== "all" && normalizeCampaignName(selectedCampaignName) === normalizeCampaignName(campaign.campaign_name)) setSelectedCampaignName("all");
      toast.success("Campanha excluída");
    } catch (deleteError) {
      toast.error(deleteError instanceof Error ? deleteError.message : "Erro ao excluir a campanha");
    }
  }

  const navigatePeriod = (direction: -1 | 1) => {
    const step = periodMode === "year"
      ? 12
      : periodMode === "month"
        ? 1
        : Number.parseInt(periodMode, 10);
    setPeriod((date) => addMonths(date, direction * step));
  };

  return (
    <div className="pb-10">
      {!embedded && <Header
        title="VGV"
        subtitle="Vendas atribuídas ao trabalho de marketing"
        actions={<div className="flex items-center gap-2"><FinancialPrivacyButton compact /><VgvCommercialReportGenerator clients={assignableClients} selectedClientId={selectedClientId} since={rangeStart} until={reportUntil} sales={sales} performance={performance} registeredCampaigns={registeredCampaigns} /><Button onClick={() => setDialogOpen(true)} icon={<Plus size={15} />} signature size="medium">Registrar venda</Button></div>}
      />}

      <div className={embedded ? "" : "px-4 sm:px-6"}>
        {embedded && <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--primary)]">Performance comercial</p><h2 className="mt-1 text-lg font-semibold text-[var(--text-title)]">VGV atribuído ao marketing</h2><p className="mt-1 text-xs text-[var(--muted-foreground)]">Vendas, ticket e comissão consolidados no período.</p></div><div className="flex items-center gap-2"><VgvCommercialReportGenerator clients={assignableClients} selectedClientId={selectedClientId} since={rangeStart} until={reportUntil} sales={sales} performance={performance} registeredCampaigns={registeredCampaigns} /><Button onClick={() => setDialogOpen(true)} icon={<Plus size={15} />} signature size="medium">Registrar venda</Button></div></div>}
        <nav ref={viewSeg.trackRef} className="relative mb-5 flex max-w-full gap-1 overflow-x-auto rounded-2xl border p-1.5" style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
          {viewSeg.indicator}
          {([
            ["overview", "Visão geral", <TrendingUp key="i" size={14} />],
            ["sales", "Vendas", <ReceiptText key="i" size={14} />],
            ["campaigns", "Campanhas", <Megaphone key="i" size={14} />],
            ["forms", "Formulários", <FileInput key="i" size={14} />],
          ] as const).map(([id, label, icon]) => <button key={id} onClick={() => setActiveView(id)} data-active={activeView === id} className={cn("relative z-[1] flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium transition-colors", activeView === id ? "text-[var(--text-title)]" : "text-[var(--muted-foreground)] hover:text-[var(--text-title)]")}>{icon}{label}</button>)}
        </nav>
        {activeView !== "forms" && <section className="mb-5 rounded-2xl border p-3 sm:p-4" style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-[1fr_1fr_minmax(260px,auto)]">
            <ClientPicker id="vgv-client-filter" eyebrow="Cliente" size="lg" clients={assignableClients} allLabel="Todos os clientes" value={selectedClientId} onChange={setSelectedClientId} aria-label="Filtrar por cliente" />
            <SearchPicker id="vgv-campaign-filter" eyebrow="Campanha" size="lg" items={campaignPickerItems} value={selectedCampaignName} onChange={setSelectedCampaignName} disabled={!registeredCampaignOptions.length} allOption={{ label: registeredCampaignOptions.length ? "Todas as campanhas" : "Nenhuma campanha cadastrada", description: registeredCampaignOptions.length ? `${registeredCampaignOptions.length} cadastrada${registeredCampaignOptions.length === 1 ? "" : "s"}` : undefined, icon: <Megaphone size={16} /> }} searchPlaceholder="Buscar campanha…" emptyText="Nenhuma campanha com esse nome" aria-label="Filtrar por campanha" />
            <div className="lc-form-control flex min-h-14 items-center gap-1 rounded-xl px-1.5 md:col-span-2 xl:col-span-1">
              <button type="button" aria-label={periodMode === "year" ? "Ano anterior" : "Período anterior"} onClick={() => navigatePeriod(-1)} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[var(--icon)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)] active:scale-90"><ChevronLeft size={17} /></button>
              <div className="min-w-0 flex-1 text-center"><span className="block text-[9px] font-semibold uppercase tracking-[.14em] text-[var(--muted-foreground)]">Período</span><span className="block truncate text-sm font-semibold capitalize text-[var(--text-title)]">{periodSelectorLabel}</span></div>
              <button type="button" aria-label={periodMode === "year" ? "Próximo ano" : "Próximo período"} onClick={() => navigatePeriod(1)} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-[var(--icon)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)] active:scale-90"><ChevronRight size={17} /></button>
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] leading-5 text-[var(--muted-foreground)]">{selectedCampaignName !== "all" ? "Mostrando só esta campanha, com o investimento, os leads e o período cadastrados nela." : selectedClientId !== "all" ? "Vendas do cliente cruzadas com as campanhas cadastradas no período." : "Visão consolidada de todos os clientes no período."}</p>
            <Segmented size="sm" className="flex-nowrap overflow-x-auto" aria-label="Tamanho do período" options={PERIOD_OPTIONS} value={periodMode} onChange={setPeriodMode} />
          </div>
        </section>}

        {isLoading ? <MarketingSkeleton /> : error ? (
          <MarketingEmptyState title="Não foi possível carregar o VGV" description={error} action={<Button onClick={() => void loadSales()} variant="outline">Tentar novamente</Button>} />
        ) : (
          <>
            {activeView === "overview" && <>
            <div className="grid gap-3 md:grid-cols-3">
              <PrimaryMetricCard label="Investimento em mídia" value={formatCurrency(metrics.spend)} icon={<Megaphone />} />
              <PrimaryMetricCard label={periodMode === "month" ? "VGV no mês" : "VGV no período"} value={formatCurrency(metrics.totalVgv)} icon={<TrendingUp />} />
              <PrimaryMetricCard label="VGC · Comissão gerada" value={formatCurrency(metrics.grossCommission)} icon={<HandCoins />} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
              <MetricCard label="Vendas registradas" value={metrics.count.toLocaleString("pt-BR")} icon={<ReceiptText />} accent="#27f2e6" />
              <MetricCard label="Ticket médio" value={formatCurrency(metrics.averageTicket)} icon={<CircleDollarSign />} accent="#a78bfa" />
              <MetricCard label="Comissão Genesy" value={formatCurrency(metrics.agencyCommission)} icon={<HandCoins />} accent="#22c55e" />
              <MetricCard label="CPL" value={metrics.leads ? formatCurrency(metrics.cpl) : "—"} icon={<UsersRound />} accent="#38bdf8" />
              <MetricCard label="CAC" value={metrics.count && metrics.spend ? formatCurrency(metrics.cac) : "—"} icon={<CircleDollarSign />} accent="#fb7185" />
              <MetricCard label="Conversão lead → venda" value={metrics.leads ? `${metrics.conversionRate.toFixed(2)}%` : "—"} icon={<ClipboardCheck />} accent="#34d399" />
              <MetricCard label="ROAS sobre VGC" value={metrics.spend ? `${metrics.commercialRoas.toFixed(1)}x` : "—"} description={metrics.spend ? `A cada R$ 1 investido, voltaram ${formatCurrency(metrics.commercialRoas)} em comissão.` : undefined} icon={<TrendingUp />} accent="#22c55e" />
            </div>

            {customMetrics.length > 0 && <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">{customMetrics.map((metric) => <MetricCard key={metric.id} label={`${metric.label} · total`} value={metric.value.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} icon={<ClipboardCheck />} accent="#818cf8" />)}</div>}

            <div className="mt-5 grid gap-5 xl:grid-cols-2">
              <ChartCard title="Evolução do VGV" description={periodMode === "month" ? "Volume vendido por dia no mês selecionado" : "Volume vendido por mês no período selecionado"}>
                <ResponsiveContainer width="100%" height={270}>
                  <AreaChart data={evolutionData} margin={{ top: 12, right: 8, left: -2, bottom: 2 }}>
                    <defs>
                      <linearGradient id="vgv-area" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#27a3ff" stopOpacity={0.5} />
                        <stop offset="100%" stopColor="#27a3ff" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 6" vertical={false} />
                    <XAxis dataKey="date" tick={axisTick} tickLine={false} axisLine={false} interval={periodMode === "month" ? 4 : 0} />
                    <YAxis tick={axisTick} tickFormatter={(value) => formatCompactCurrency(Number(value))} tickLine={false} axisLine={false} width={76} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(value) => [formatCurrency(Number(value)), "VGV"]} labelFormatter={(label) => periodMode === "month" ? `Dia ${label}` : String(label)} />
                    <Area type="monotone" dataKey="value" stroke="#27a3ff" strokeWidth={3} fill="url(#vgv-area)" activeDot={{ r: 5, fill: "#27a3ff", stroke: "var(--text-title)", strokeWidth: 2 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="VGV por corretor" description="Corretores com maior volume no período">
                {brokerData.length ? (
                  <ResponsiveContainer width="100%" height={270}>
                    <BarChart data={brokerData} layout="vertical" margin={{ top: 8, right: 12, left: 4, bottom: 2 }}>
                      <defs>
                        <linearGradient id="vgv-broker-bar" x1="0" y1="0" x2="1" y2="0">
                          <stop offset="0%" stopColor="#27a3ff" stopOpacity={0.7} />
                          <stop offset="100%" stopColor="#27f2e6" />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="4 6" horizontal={false} />
                      <XAxis type="number" tick={axisTick} tickFormatter={(value) => formatCompactCurrency(Number(value))} tickLine={false} axisLine={false} />
                      <YAxis type="category" dataKey="name" width={94} tick={axisTick} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(value) => [formatCurrency(Number(value)), "VGV"]} />
                      <Bar dataKey="value" fill="url(#vgv-broker-bar)" radius={[3, 9, 9, 3]} maxBarSize={28} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : <div className="flex h-[270px] items-center justify-center text-sm text-[var(--muted-foreground)]">Registre uma venda para visualizar o ranking.</div>}
              </ChartCard>
            </div>
            </>}

            {(activeView === "overview" || activeView === "sales") && <section className="mt-5 overflow-hidden rounded-2xl border" style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
              <div className="flex items-center justify-between border-b px-4 py-4 sm:px-5" style={{ borderColor: "var(--border)" }}>
                <div>
                  <h2 className="text-sm font-semibold">Vendas registradas</h2>
                  <p className="text-xs text-[var(--muted-foreground)]">{metrics.count} {metrics.count === 1 ? "registro no período" : "registros no período"}</p>
                </div>
                <UsersRound size={18} className="text-[var(--muted-foreground)]" />
              </div>
              {analysisSales.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left text-sm">
                    <thead className="text-[11px] uppercase tracking-wide text-[var(--muted-foreground)]">
                      <tr>
                        <th className="px-5 py-3 font-medium">Corretor</th>
                        <th className="px-5 py-3 font-medium">Comprador</th>
                        <th className="px-5 py-3 font-medium">Data</th>
                        <th className="px-5 py-3 font-medium">Campanha</th>
                        <th className="px-5 py-3 text-right font-medium">Valor da venda</th>
                        <th className="px-5 py-3 text-right font-medium">Comissão comercial</th>
                        <th className="px-5 py-3 text-right font-medium">Comissão Genesy</th>
                        <th className="w-14 px-3 py-3"><span className="sr-only">Ações</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysisSales.map((sale) => (
                        <tr key={sale.id} className="border-t transition-colors hover:bg-[var(--hover)]" style={{ borderColor: "var(--border)" }}>
                          <td className="px-5 py-3.5 font-medium">{sale.broker_name}</td>
                          <td className="px-5 py-3.5 text-[var(--text-body)]">{sale.buyer_name || sale.client_name}</td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-[var(--muted-foreground)]">{format(parseISO(sale.sale_date), "dd/MM/yyyy")}</td>
                          <td className="max-w-[220px] truncate px-5 py-3.5 text-xs text-[var(--text-body)]">{sale.campaign_name || "—"}</td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold">{formatCurrency(sale.sale_value)}</td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right"><span className="block font-medium">{formatCurrency(calculateSaleCommissions(sale).grossCommission)}</span><span className="text-[10px] text-[var(--muted-foreground)]">{sale.commission_percentage.toLocaleString("pt-BR")}% do VGV</span></td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right">
                            <span className="block text-xs text-[var(--muted-foreground)]">{sale.include_agency_commission ? formatCurrency(calculateSaleCommissions(sale).genesyCommission) : "Não incluída"}</span>
                            {sale.include_agency_commission && <span className="text-[10px] text-[var(--muted-foreground)]">{sale.agency_share_percentage.toLocaleString("pt-BR")}% da comissão</span>}
                          </td>
                          <td className="px-3 py-3.5 text-right"><div className="flex justify-end gap-1">
                            {sale.can_edit && (
                              <button
                                aria-label={`Editar venda de ${sale.client_name}`}
                                onClick={() => { setEditingSale(sale); setDialogOpen(true); }}
                                className="rounded-lg p-2 text-[var(--muted-foreground)] transition-colors hover:bg-[var(--hover)] hover:text-[var(--text-title)]"
                              >
                                <Pencil size={15} />
                              </button>
                            )}
                            {sale.can_delete && (
                              <button
                                aria-label={`Apagar venda de ${sale.client_name}`}
                                onClick={() => void deleteSale(sale)}
                                className="rounded-lg p-2 text-[var(--muted-foreground)] transition-colors hover:bg-red-500/10 hover:text-red-400"
                              >
                                <Trash2 size={15} />
                              </button>
                            )}
                          </div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-5">
                  <MarketingEmptyState title="Nenhuma venda neste período" description="Registre a primeira venda atribuída ao seu trabalho de marketing." action={<Button onClick={() => setDialogOpen(true)} icon={<Plus />}>Registrar venda</Button>} />
                </div>
              )}
            </section>}
            {activeView === "campaigns" && <CampaignPerformanceSection rows={campaignRows} rawRows={registeredCampaigns.filter((row) => (selectedClientId === "all" || row.agency_client_id === selectedClientId) && (selectedCampaignName === "all" || normalizeCampaignName(row.campaign_name) === normalizeCampaignName(selectedCampaignName)))} onAdd={() => { setEditingPerformance(null); setPerformanceDialogOpen(true); }} onEdit={(row) => { setEditingPerformance(row); setPerformanceDialogOpen(true); }} onDelete={deleteCampaign} />}
            {activeView === "forms" && <VgvFormsSection forms={forms} onCreate={() => { setEditingForm(null); setFormDialogOpen(true); }} onEdit={(form) => { setEditingForm(form); setFormDialogOpen(true); }} onToggle={async (form) => { try { const status = form.status === "active" ? "paused" : "active"; await request(`/api/marketing/vgv/forms/${form.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }); setForms((items) => items.map((item) => item.id === form.id ? { ...item, status } : item)); toast.success(status === "active" ? "Formulário ativado" : "Formulário pausado"); } catch (toggleError) { toast.error(toggleError instanceof Error ? toggleError.message : "Erro ao alterar o formulário"); } }} />}
          </>
        )}
      </div>

      <SaleDialog
        open={dialogOpen}
        onOpenChange={(nextOpen) => { setDialogOpen(nextOpen); if (!nextOpen) setEditingSale(null); }}
        sale={editingSale}
        defaultDate={format(new Date(), "yyyy-MM-dd") >= rangeStart && format(new Date(), "yyyy-MM-dd") < rangeEnd ? format(new Date(), "yyyy-MM-dd") : rangeStart}
        onCreated={(sale) => {
          if (sale.sale_date >= rangeStart && sale.sale_date < rangeEnd) setSales((items) => [sale, ...items]);
        }}
        onUpdated={(sale) => setSales((items) => sale.sale_date >= rangeStart && sale.sale_date < rangeEnd ? items.map((item) => item.id === sale.id ? sale : item) : items.filter((item) => item.id !== sale.id))}
        clients={assignableClients}
        campaigns={registeredCampaigns}
        brokerSuggestions={brokerSuggestions}
      />
      <PerformanceDialog open={performanceDialogOpen} onOpenChange={(nextOpen) => { setPerformanceDialogOpen(nextOpen); if (!nextOpen) setEditingPerformance(null); }} clients={assignableClients} defaultStart={rangeStart} defaultEnd={format(subDays(range.end, 1), "yyyy-MM-dd")} row={editingPerformance} onCreated={(row) => { setRegisteredCampaigns((items) => [row, ...items]); if (row.period_start < rangeEnd && row.period_end >= rangeStart) setPerformance((items) => [row, ...items]); }} onUpdated={(row) => { setRegisteredCampaigns((items) => items.map((item) => item.id === row.id ? row : item)); setPerformance((items) => row.period_start < rangeEnd && row.period_end >= rangeStart ? (items.some((item) => item.id === row.id) ? items.map((item) => item.id === row.id ? row : item) : [row, ...items]) : items.filter((item) => item.id !== row.id)); if (editingPerformance && (editingPerformance.agency_client_id !== row.agency_client_id || editingPerformance.campaign_name !== row.campaign_name)) setSales((items) => items.map((sale) => sale.agency_client_id === editingPerformance.agency_client_id && sale.campaign_name === editingPerformance.campaign_name ? { ...sale, agency_client_id: row.agency_client_id, campaign_name: row.campaign_name } : sale)); }} />
      <VgvFormDialog open={formDialogOpen} onOpenChange={(nextOpen) => { setFormDialogOpen(nextOpen); if (!nextOpen) setEditingForm(null); }} clients={assignableClients} form={editingForm} onSaved={(form) => setForms((items) => items.some((item) => item.id === form.id) ? items.map((item) => item.id === form.id ? form : item) : [form, ...items])} />
    </div>
  );
}

const emptySale = (defaultDate: string): MarketingVgvSaleInput => ({ sale_value: 0, broker_name: "", client_name: "", commission_percentage: 0, sale_date: defaultDate, agency_client_id: null, buyer_name: "", campaign_name: "", development_name: "", include_agency_commission: true, agency_share_percentage: 100, ...CAMPOS_INTELIGENCIA_VAZIOS });
const controlClass = "lc-form-control min-h-11 rounded-xl px-3 text-sm";

function SaleDialog({ open, onOpenChange, defaultDate, onCreated, onUpdated, clients, campaigns, sale, brokerSuggestions }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultDate: string;
  onCreated: (sale: MarketingVgvSale) => void;
  onUpdated: (sale: MarketingVgvSale) => void;
  clients: Array<{ id: string; name: string; status?: string; company_type?: string }>;
  campaigns: MarketingVgvCampaignPerformance[];
  sale: MarketingVgvSale | null;
  brokerSuggestions: string[];
}) {
  const [form, setForm] = useState<MarketingVgvSaleInput>(() => emptySale(defaultDate));
  const [isSaving, setIsSaving] = useState(false);
  const availableCampaigns = useMemo(() => {
    const options = new Map<string, MarketingVgvCampaignPerformance>();
    campaigns.filter((row) => row.agency_client_id === form.agency_client_id).forEach((row) => options.set(normalizeCampaignName(row.campaign_name), row));
    return Array.from(options.values()).sort((a, b) => a.campaign_name.localeCompare(b.campaign_name, "pt-BR"));
  }, [campaigns, form.agency_client_id]);
  const campaignItems = useMemo<PickerItem[]>(() => {
    const items: PickerItem[] = availableCampaigns.map((row) => ({ id: row.campaign_name, label: row.campaign_name, description: [row.development_name, `${formatCurrency(row.spend)} · ${row.leads} leads`].filter(Boolean).join(" · "), icon: <Megaphone size={15} /> }));
    if (sale?.campaign_name && !items.some((item) => item.id === sale.campaign_name)) items.unshift({ id: sale.campaign_name, label: sale.campaign_name, description: "Campanha atual desta venda", icon: <Megaphone size={15} /> });
    return items;
  }, [availableCampaigns, sale?.campaign_name]);
  const { grossCommission, genesyCommission } = calculateSaleCommissions({ sale_value: form.sale_value, commission_percentage: form.commission_percentage, include_agency_commission: Boolean(form.include_agency_commission), agency_share_percentage: form.agency_share_percentage ?? 0 });

  useEffect(() => {
    if (open) setForm(sale ? {
      sale_value: sale.sale_value,
      broker_name: sale.broker_name,
      client_name: sale.client_name,
      commission_percentage: sale.commission_percentage,
      sale_date: sale.sale_date,
      agency_client_id: sale.agency_client_id,
      buyer_name: sale.buyer_name ?? sale.client_name,
      campaign_name: sale.campaign_name ?? "",
      development_name: sale.development_name ?? "",
      include_agency_commission: sale.include_agency_commission,
      agency_share_percentage: sale.agency_share_percentage,
      custom_answers: sale.custom_answers,
      ...(Object.fromEntries((Object.keys(CAMPOS_INTELIGENCIA_VAZIOS) as Array<keyof CamposInteligenciaVenda>).map((key) => [key, sale[key] ?? null])) as Partial<CamposInteligenciaVenda>),
    } : emptySale(defaultDate));
  }, [defaultDate, open, sale]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (form.sale_value <= 0) { toast.error("Informe o valor da venda"); return; }
    setIsSaving(true);
    try {
      const data = await request<{ sale: MarketingVgvSale }>(sale ? `/api/marketing/vgv/${sale.id}` : "/api/marketing/vgv", {
        method: sale ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (sale) onUpdated(data.sale); else onCreated(data.sale);
      onOpenChange(false);
      toast.success(sale ? "Venda atualizada" : "Venda registrada");
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : "Erro ao registrar a venda");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{sale ? "Editar venda" : "Registrar venda"}</DialogTitle>
            <DialogDescription>{sale ? "Atualize os dados comerciais, a campanha e os percentuais desta venda." : "De onde veio a venda, os dados dela, o imóvel, o comprador e a comissão."}</DialogDescription>
          </DialogHeader>
          <div className="mt-5 space-y-3">
            <FormSection step={1} title="Origem" description="Cliente e campanha que trouxeram o comprador.">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Cliente da agência" htmlFor="vgv-agency-client" className="sm:col-span-2">
                  <ClientPicker id="vgv-agency-client" required size="lg" clients={clients} value={form.agency_client_id ?? ""} onChange={(agency_client_id) => setForm((current) => ({ ...current, agency_client_id, campaign_name: "", development_name: "" }))} placeholder="Selecionar cliente" aria-label="Cliente da agência" />
                </FormField>
                <FormField label="Campanha vinculada" htmlFor="vgv-campaign" hint={!form.agency_client_id ? "Escolha o cliente para ver as campanhas dele." : !campaignItems.length ? "Este cliente ainda não tem campanhas cadastradas. Digite o nome ou cadastre na aba Campanhas." : undefined}>
                  {campaignItems.length ? (
                    <SearchPicker id="vgv-campaign" required items={campaignItems} value={form.campaign_name ?? ""} onChange={(campaign_name) => { const selected = availableCampaigns.find((row) => row.campaign_name === campaign_name); setForm((current) => ({ ...current, campaign_name, development_name: selected?.development_name || current.development_name })); }} placeholder="Selecionar campanha" searchPlaceholder="Buscar campanha…" aria-label="Campanha vinculada" />
                  ) : (
                    <Input id="vgv-campaign" required maxLength={200} disabled={!form.agency_client_id} placeholder={form.agency_client_id ? "Nome da campanha" : "Selecione o cliente"} value={form.campaign_name ?? ""} onChange={(event) => setForm((current) => ({ ...current, campaign_name: event.target.value }))} className={controlClass} />
                  )}
                </FormField>
                <FormField label="Empreendimento" htmlFor="vgv-development" hint={form.development_name && availableCampaigns.some((row) => row.campaign_name === form.campaign_name && row.development_name === form.development_name) ? "Preenchido pela campanha." : undefined}>
                  <Input id="vgv-development" required maxLength={200} placeholder="Ex.: Residencial Áurea" value={form.development_name ?? ""} onChange={(event) => setForm((current) => ({ ...current, development_name: event.target.value }))} className={controlClass} />
                </FormField>
              </div>
            </FormSection>

            <FormSection step={2} title="Venda" description="O que foi vendido, quando e por quem.">
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Valor da venda (VGV)" htmlFor="vgv-sale-value">
                  <MoneyInput value={form.sale_value} onChange={(sale_value) => setForm((current) => ({ ...current, sale_value }))} max={999_999_999.99} className="lc-form-control min-h-11 rounded-xl text-base font-semibold" />
                </FormField>
                <FormField label="Data da venda" htmlFor="vgv-sale-date">
                  <Input id="vgv-sale-date" required type="date" value={form.sale_date} onChange={(event) => setForm((current) => ({ ...current, sale_date: event.target.value }))} className="min-h-11 rounded-xl" />
                </FormField>
                <FormField label="Corretor" htmlFor="vgv-broker">
                  <Input id="vgv-broker" required maxLength={160} list="vgv-broker-suggestions" autoComplete="off" placeholder="Ex.: Marina Alves" value={form.broker_name} onChange={(event) => setForm((current) => ({ ...current, broker_name: event.target.value }))} className={controlClass} />
                  <datalist id="vgv-broker-suggestions">{brokerSuggestions.map((name) => <option key={name} value={name} />)}</datalist>
                </FormField>
                <FormField label="Lead comprador" htmlFor="vgv-client">
                  <Input id="vgv-client" required maxLength={160} placeholder="Ex.: João e Ana" value={form.buyer_name ?? ""} onChange={(event) => setForm((current) => ({ ...current, buyer_name: event.target.value, client_name: event.target.value }))} className={controlClass} />
                </FormField>
              </div>
            </FormSection>

            <CamposVendaPainel firstStep={3} value={form} onChange={(next) => setForm((current) => ({ ...current, ...next }))} />

            <FormSection step={5} title="Comissão" description="Percentual do cliente sobre a venda e a parte da Genesy.">
              <div className="space-y-3">
                <FormField label="Comissão comercial sobre o VGV" htmlFor="vgv-commission">
                  <PercentInput id="vgv-commission" required value={form.commission_percentage} onChange={(commission_percentage) => setForm((current) => ({ ...current, commission_percentage }))} presets={[3, 4, 5, 6]} placeholder="3,5" />
                </FormField>
                <ToggleRow checked={Boolean(form.include_agency_commission)} onChange={(include_agency_commission) => setForm((current) => ({ ...current, include_agency_commission }))} title="Incluir Comissão Genesy" description="Calcula a parte da Genesy sobre a comissão comercial." />
                {form.include_agency_commission && (
                  <FormField label="Parte da Genesy sobre a comissão" htmlFor="vgv-agency-share">
                    <PercentInput id="vgv-agency-share" value={form.agency_share_percentage ?? 0} onChange={(agency_share_percentage) => setForm((current) => ({ ...current, agency_share_percentage }))} presets={[10, 20, 30, 50, 100]} />
                  </FormField>
                )}
                <div className="grid grid-cols-3 gap-2 rounded-xl border p-3" style={{ borderColor: "var(--glass-border)", background: "var(--hover)" }}>
                  <SummaryValue label="VGV" value={formatCurrency(form.sale_value)} />
                  <SummaryValue label="Comissão" value={formatCurrency(grossCommission)} />
                  <SummaryValue label="Genesy" value={form.include_agency_commission ? formatCurrency(genesyCommission) : "—"} highlight />
                </div>
              </div>
            </FormSection>
          </div>
          <DialogFooter className="mt-5">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" loading={isSaving} loadingLabel="Salvando">{sale ? "Salvar alterações" : "Registrar venda"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SummaryValue({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return <div className="min-w-0"><p className="text-[10px] uppercase tracking-[.1em] text-[var(--muted-foreground)]">{label}</p><p className={cn("mt-0.5 truncate text-sm font-semibold tabular-nums", highlight ? "text-emerald-400" : "text-[var(--text-title)]")}>{value}</p></div>;
}

function PerformanceDialog({ open, onOpenChange, clients, defaultStart, defaultEnd, onCreated, onUpdated, row }: { open: boolean; onOpenChange: (open: boolean) => void; clients: Array<{ id: string; name: string; status?: string; company_type?: string }>; defaultStart: string; defaultEnd: string; onCreated: (row: MarketingVgvCampaignPerformance) => void; onUpdated: (row: MarketingVgvCampaignPerformance) => void; row: MarketingVgvCampaignPerformance | null }) {
  const empty = useMemo(() => ({ agency_client_id: "", campaign_name: "", development_name: "", period_start: defaultStart, period_end: defaultEnd, spend: 0, leads: 0 }), [defaultEnd, defaultStart]);
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (open) setForm(row ? { agency_client_id: row.agency_client_id, campaign_name: row.campaign_name, development_name: row.development_name ?? "", period_start: row.period_start, period_end: row.period_end, spend: row.spend, leads: row.leads } : empty); }, [empty, open, row]);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (form.period_end < form.period_start) { toast.error("A data final precisa ser depois do início"); return; }
    setSaving(true);
    try {
      const data = await request<{ performance: MarketingVgvCampaignPerformance }>(row ? `/api/marketing/vgv/performance/${row.id}` : "/api/marketing/vgv/performance", { method: row ? "PATCH" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      if (row) onUpdated(data.performance); else onCreated(data.performance);
      onOpenChange(false);
      toast.success(row ? "Campanha atualizada" : "Dados de campanha adicionados");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao salvar"); } finally { setSaving(false); }
  }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="sm:max-w-xl"><form onSubmit={submit}>
    <DialogHeader><DialogTitle>{row ? "Editar campanha" : "Dados de mídia da campanha"}</DialogTitle><DialogDescription>Os totais da campanha ligam investimento e leads às vendas para calcular CPL, CAC, conversão e ROAS.</DialogDescription></DialogHeader>
    <div className="mt-5 space-y-3">
      <FormSection step={1} title="Campanha">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Cliente" htmlFor="perf-client" className="sm:col-span-2"><ClientPicker id="perf-client" required size="lg" clients={clients} value={form.agency_client_id} onChange={(agency_client_id) => setForm({ ...form, agency_client_id })} placeholder="Selecionar cliente" aria-label="Cliente da campanha" /></FormField>
          <FormField label="Nome da campanha" htmlFor="perf-campaign"><Input id="perf-campaign" required maxLength={200} placeholder="Ex.: [Áurea] - Leads - Form" value={form.campaign_name} onChange={(event) => setForm({ ...form, campaign_name: event.target.value })} className={controlClass} /></FormField>
          <FormField label="Empreendimento" htmlFor="perf-development" optional hint="Preenche sozinho o empreendimento ao registrar uma venda desta campanha."><Input id="perf-development" maxLength={200} placeholder="Ex.: Residencial Áurea" value={form.development_name} onChange={(event) => setForm({ ...form, development_name: event.target.value })} className={controlClass} /></FormField>
        </div>
      </FormSection>
      <FormSection step={2} title="Resultado de mídia">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Início" htmlFor="perf-start"><Input id="perf-start" type="date" required value={form.period_start} onChange={(event) => setForm({ ...form, period_start: event.target.value })} className="min-h-11 rounded-xl" /></FormField>
          <FormField label="Fim" htmlFor="perf-end"><Input id="perf-end" type="date" required value={form.period_end} onChange={(event) => setForm({ ...form, period_end: event.target.value })} className="min-h-11 rounded-xl" /></FormField>
          <FormField label="Investimento" htmlFor="perf-spend"><MoneyInput value={form.spend} onChange={(spend) => setForm({ ...form, spend })} className="lc-form-control min-h-11 rounded-xl" /></FormField>
          <FormField label="Leads gerados" htmlFor="perf-leads"><NumberStepper id="perf-leads" value={form.leads} onChange={(leads) => setForm({ ...form, leads })} step={1} /></FormField>
        </div>
        <p className="mt-3 rounded-xl px-3 py-2.5 text-[11px] text-[var(--muted-foreground)]" style={{ background: "var(--hover)" }}>CPL desta campanha: <strong className="text-[var(--text-title)]">{form.leads && form.spend ? formatCurrency(form.spend / form.leads) : "—"}</strong></p>
      </FormSection>
    </div>
    <DialogFooter className="mt-5"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button><Button type="submit" loading={saving}>{row ? "Salvar alterações" : "Salvar dados"}</Button></DialogFooter>
  </form></DialogContent></Dialog>;
}

const ESSENTIAL_SALE_QUESTIONS = ["Nome do corretor", "Data da venda", "Valor da venda", "Lead comprador", "Campanha", "Empreendimento"];
const FIELD_SUGGESTIONS: Array<Pick<MarketingVgvCustomField, "label" | "type">> = [
  { label: "Renda familiar", type: "number" },
  { label: "Forma de pagamento", type: "text" },
  { label: "Unidade / apartamento", type: "text" },
  { label: "Valor de entrada", type: "number" },
  { label: "Como o lead chegou ao corretor", type: "text" },
];

function VgvFormsSection({ forms, onCreate, onEdit, onToggle }: { forms: MarketingVgvForm[]; onCreate: () => void; onEdit: (form: MarketingVgvForm) => void; onToggle: (form: MarketingVgvForm) => Promise<void> }) {
  const copy = async (slug: string) => { const url = `${window.location.origin}/venda/${slug}`; await navigator.clipboard.writeText(url); toast.success("Link copiado"); };
  return <section>
    <div className="mb-4 flex flex-col gap-3 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between" style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
      <div><h2 className="text-sm font-semibold">Formulários de registro de venda</h2><p className="mt-1 text-xs text-[var(--muted-foreground)]">Um link por cliente. O corretor preenche e a venda entra aqui sozinha. As regras de comissão não aparecem para ele.</p></div>
      <Button onClick={onCreate} icon={<Plus />} signature>Novo formulário</Button>
    </div>
    {forms.length ? <div className="grid gap-3 md:grid-cols-2">{forms.map((form) => {
      const active = form.status === "active";
      return <article key={form.id} className={cn("flex flex-col rounded-2xl border p-4 transition-colors", !active && "opacity-80")} style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
        <div className="flex items-start gap-3">
          <Avatar name={form.client_name} size={40} />
          <div className="min-w-0 flex-1"><h3 className="truncate text-sm font-semibold">{form.name}</h3><p className="mt-0.5 truncate text-[11px] text-[var(--muted-foreground)]">{form.client_name}</p></div>
          <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-medium", active ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-400")}><span className={cn("h-1.5 w-1.5 rounded-full", active ? "bg-emerald-400" : "bg-amber-400")} />{active ? "Recebendo vendas" : "Pausado"}</span>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <MiniStat label="Comissão" value={`${form.default_commission_percentage.toLocaleString("pt-BR")}%`} />
          <MiniStat label="Genesy" value={form.include_agency_commission ? `${form.agency_share_percentage.toLocaleString("pt-BR")}%` : "—"} />
          <MiniStat label="Perguntas" value={String(ESSENTIAL_SALE_QUESTIONS.length + form.custom_fields.length)} />
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[10px] text-[var(--muted-foreground)]"><Lock size={11} />Percentuais privados, usados só no cálculo interno.</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <FormAction onClick={() => void copy(form.slug)} icon={<Copy size={13} />}>Copiar link</FormAction>
          <FormAction href={`/venda/${form.slug}`} icon={<ExternalLink size={13} />}>Abrir</FormAction>
          <FormAction onClick={() => onEdit(form)} icon={<Pencil size={13} />}>Editar</FormAction>
          <FormAction onClick={() => void onToggle(form)} icon={active ? <Pause size={13} /> : <Play size={13} />}>{active ? "Pausar" : "Ativar"}</FormAction>
        </div>
      </article>;
    })}</div> : <MarketingEmptyState title="Nenhum formulário de venda" description="Crie um link vinculado ao cliente para receber as vendas direto dos corretores." action={<Button onClick={onCreate} icon={<Plus />}>Criar formulário</Button>} />}
  </section>;
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl px-2 py-2" style={{ background: "var(--hover)" }}><p className="text-sm font-semibold tabular-nums text-[var(--text-title)]">{value}</p><p className="mt-0.5 text-[10px] text-[var(--muted-foreground)]">{label}</p></div>;
}

function FormAction({ onClick, href, icon, children }: { onClick?: () => void; href?: string; icon: ReactNode; children: ReactNode }) {
  const className = "flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-medium text-[var(--text-body)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)]";
  if (href) return <a href={href} target="_blank" rel="noreferrer" className={className} style={{ borderColor: "var(--glass-border)" }}>{icon}{children}</a>;
  return <button type="button" onClick={onClick} className={className} style={{ borderColor: "var(--glass-border)" }}>{icon}{children}</button>;
}

function VgvFormDialog({ open, onOpenChange, clients, form: editing, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; clients: Array<{ id: string; name: string; status?: string; company_type?: string }>; form: MarketingVgvForm | null; onSaved: (form: MarketingVgvForm) => void }) {
  const [clientId, setClientId] = useState(""); const [name, setName] = useState(""); const [commission, setCommission] = useState(0); const [includeShare, setIncludeShare] = useState(false); const [share, setShare] = useState(0); const [fields, setFields] = useState<MarketingVgvCustomField[]>([]); const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    setClientId(editing?.agency_client_id ?? ""); setName(editing?.name ?? ""); setCommission(editing?.default_commission_percentage ?? 0); setIncludeShare(editing?.include_agency_commission ?? false); setShare(editing?.agency_share_percentage ?? 0); setFields(editing?.custom_fields.map((field) => ({ ...field })) ?? []);
  }, [editing, open]);
  const clientName = clients.find((client) => client.id === clientId)?.name;
  const addField = (preset?: Pick<MarketingVgvCustomField, "label" | "type">) => setFields((items) => [...items, { id: `campo_${Date.now()}`, label: preset?.label ?? "", type: preset?.type ?? "text", required: false, include_in_dashboard: preset?.type === "number" }]);
  const patchField = (id: string, patch: Partial<MarketingVgvCustomField>) => setFields((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item));
  const unusedSuggestions = FIELD_SUGGESTIONS.filter((suggestion) => !fields.some((field) => field.label.trim().toLocaleLowerCase("pt-BR") === suggestion.label.toLocaleLowerCase("pt-BR")));
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const payload = { name, default_commission_percentage: commission, include_agency_commission: includeShare, agency_share_percentage: share, custom_fields: fields };
      if (editing) {
        const data = await request<{ form: MarketingVgvForm }>(`/api/marketing/vgv/forms/${editing.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        onSaved({ ...editing, ...data.form });
        toast.success("Formulário atualizado");
      } else {
        const data = await request<{ form: MarketingVgvForm }>("/api/marketing/vgv/forms", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ agency_client_id: clientId, ...payload }) });
        onSaved(data.form);
        toast.success("Formulário criado e vinculado ao cliente");
      }
      onOpenChange(false);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Erro ao salvar o formulário"); } finally { setSaving(false); }
  }
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent className="sm:max-w-2xl"><form onSubmit={submit}>
    <DialogHeader><DialogTitle>{editing ? "Editar formulário de venda" : "Novo formulário de venda"}</DialogTitle><DialogDescription>{editing ? "O link continua o mesmo. As mudanças valem para as próximas vendas." : "O cliente e as regras de comissão ficam presos ao link, sem aparecer para o corretor."}</DialogDescription></DialogHeader>
    <div className="mt-5 space-y-3">
      <FormSection step={1} title="Cliente e nome">
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label="Cliente" htmlFor="form-client" hint={editing ? "O cliente de um formulário existente não muda." : undefined}><ClientPicker id="form-client" required size="lg" disabled={Boolean(editing)} clients={clients} value={clientId} onChange={setClientId} placeholder="Selecionar cliente" aria-label="Cliente do formulário" /></FormField>
          <FormField label="Nome do formulário" htmlFor="form-name" optional><Input id="form-name" maxLength={160} placeholder={clientName ? `Registro de venda — ${clientName}` : "Registro de venda"} value={name} onChange={(event) => setName(event.target.value)} className={controlClass} /></FormField>
        </div>
      </FormSection>
      <FormSection step={2} title="Regras de comissão" description="Privadas: o corretor não vê estes percentuais.">
        <div className="space-y-3">
          <FormField label="Comissão do cliente sobre a venda" htmlFor="form-commission"><PercentInput id="form-commission" value={commission} onChange={setCommission} presets={[3, 4, 5, 6]} /></FormField>
          <ToggleRow checked={includeShare} onChange={setIncludeShare} title="Incluir Comissão Genesy" description="Calcula a parte da Genesy em cada venda recebida." />
          {includeShare && <FormField label="Parte da Genesy sobre a comissão" htmlFor="form-share"><PercentInput id="form-share" value={share} onChange={setShare} presets={[10, 20, 30, 50, 100]} /></FormField>}
        </div>
      </FormSection>
      <FormSection step={3} title="Perguntas" description="As essenciais já vêm prontas. Acrescente o que mais quiser saber.">
        <div className="flex flex-wrap gap-1.5">{ESSENTIAL_SALE_QUESTIONS.map((label) => <span key={label} className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] text-[var(--muted-foreground)]" style={{ background: "var(--hover)" }}><Lock size={9} />{label}</span>)}</div>
        <div className="mt-3 space-y-2">{fields.map((field, index) => <div key={field.id} className="rounded-xl border p-3" style={{ borderColor: "var(--glass-border)", background: "var(--glass-bg)" }}>
          <div className="flex items-center gap-2">
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[var(--choice-active-bg)] text-[11px] font-semibold text-[var(--text-title)]">{ESSENTIAL_SALE_QUESTIONS.length + index + 1}</span>
            <Input aria-label={`Pergunta extra ${index + 1}`} required autoFocus={!field.label} maxLength={120} placeholder="Escreva a pergunta" value={field.label} onChange={(event) => patchField(field.id, { label: event.target.value })} className={cn(controlClass, "flex-1")} />
            <button type="button" aria-label={`Remover pergunta ${index + 1}`} onClick={() => setFields((items) => items.filter((item) => item.id !== field.id))} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[var(--muted-foreground)] transition hover:bg-rose-500/10 hover:text-rose-400"><Trash2 size={15} /></button>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-9">
            <Segmented size="sm" aria-label="Tipo de resposta" value={field.type} onChange={(type) => patchField(field.id, { type, include_in_dashboard: type === "number" && field.include_in_dashboard })} options={[{ value: "text", label: "Texto" }, { value: "number", label: "Número" }]} />
            <ChipToggle checked={field.required} onChange={(required) => patchField(field.id, { required })}>Obrigatória</ChipToggle>
            {field.type === "number" && <ChipToggle checked={field.include_in_dashboard} onChange={(include_in_dashboard) => patchField(field.id, { include_in_dashboard })}>Somar no dashboard</ChipToggle>}
          </div>
        </div>)}</div>
        <button type="button" onClick={() => addField()} className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed text-xs font-medium text-[var(--text-title)] transition hover:bg-[var(--hover)]" style={{ borderColor: "var(--glass-border)" }}><Plus size={14} />Adicionar pergunta</button>
        {unusedSuggestions.length > 0 && fields.length < 20 && <div className="mt-3"><p className="mb-1.5 text-[10px] text-[var(--muted-foreground)]">Sugestões rápidas</p><div className="flex flex-wrap gap-1.5">{unusedSuggestions.map((suggestion) => <button key={suggestion.label} type="button" onClick={() => addField(suggestion)} className="inline-flex min-h-8 items-center gap-1 rounded-full border px-3 text-[11px] text-[var(--text-body)] transition hover:bg-[var(--hover)]" style={{ borderColor: "var(--glass-border)" }}><Plus size={11} />{suggestion.label}</button>)}</div></div>}
      </FormSection>
    </div>
    <DialogFooter className="mt-5"><Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button><Button type="submit" loading={saving}>{editing ? "Salvar alterações" : "Criar formulário"}</Button></DialogFooter>
  </form></DialogContent></Dialog>;
}

function CampaignPerformanceSection({ rows, rawRows, onAdd, onEdit, onDelete }: { rows: ReturnType<typeof calculateCampaignRows>; rawRows: MarketingVgvCampaignPerformance[]; onAdd: () => void; onEdit: (row: MarketingVgvCampaignPerformance) => void; onDelete: (row: MarketingVgvCampaignPerformance) => Promise<void> }) {
  return <section className="overflow-hidden rounded-2xl border" style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
    <div className="flex flex-col gap-3 border-b p-5 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: "var(--border)" }}>
      <div><h2 className="text-sm font-semibold">Economia por campanha</h2><p className="mt-1 text-xs text-[var(--muted-foreground)]">Cruza mídia, vendas e comissão comercial. O ROAS VGC mostra quantas vezes a comissão retornou o investimento.</p></div>
      <Button onClick={onAdd} icon={<Plus />} signature>Adicionar dados de mídia</Button>
    </div>
    {rows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[1220px] text-left text-xs">
      <thead className="text-[10px] uppercase tracking-wide text-[var(--muted-foreground)]"><tr>{["Cliente / campanha", "Investimento", "Leads", "Vendas", "Comissão gerada", "CPL", "CAC", "Conversão", "ROAS VGV", "ROAS VGC"].map((label) => <th key={label} className="px-4 py-3 font-medium">{label}</th>)}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.key} className="border-t" style={{ borderColor: "var(--border)" }}>
        <td className="px-4 py-3"><strong className="block text-[var(--text-title)]">{row.campaignName}</strong><span className="text-[10px] text-[var(--muted-foreground)]">{row.clientName}</span></td>
        <td className="px-4 py-3">{formatCurrency(row.spend)}</td><td className="px-4 py-3">{row.leads}</td><td className="px-4 py-3">{row.sales}</td><td className="px-4 py-3">{formatCurrency(row.grossCommission)}</td>
        <td className="px-4 py-3">{row.leads ? formatCurrency(row.cpl) : "—"}</td><td className="px-4 py-3">{row.sales ? formatCurrency(row.cac) : "—"}</td><td className="px-4 py-3">{row.leads ? `${row.conversionRate.toFixed(2)}%` : "—"}</td><td className="px-4 py-3">{row.spend ? `${row.roas.toFixed(1)}x` : "—"}</td><td className="px-4 py-3 font-semibold text-emerald-400">{row.spend ? `${row.commercialRoas.toFixed(1)}x` : "—"}</td>
      </tr>)}</tbody>
    </table></div> : <div className="p-5"><MarketingEmptyState title="Sem dados de campanha" description="Informe investimento e leads para calcular CPL, CAC, conversão e ROAS." action={<Button onClick={onAdd} icon={<Plus />}>Adicionar dados</Button>} /></div>}
    {rawRows.length > 0 && <div className="border-t p-4" style={{ borderColor: "var(--border)" }}><div className="mb-3"><p className="text-xs font-semibold text-[var(--text-title)]">Campanhas cadastradas</p><p className="mt-1 text-[11px] text-[var(--muted-foreground)]">Edite ou exclua campanhas de qualquer período sem alterar as vendas já registradas.</p></div><div className="space-y-2">{rawRows.map((row) => <div key={row.id} className="flex flex-col gap-3 rounded-xl border px-3 py-3 text-xs sm:flex-row sm:items-center" style={{ borderColor: "var(--glass-border)" }}><span className="min-w-0 flex-1"><strong className="block truncate text-[var(--text-title)]">{row.campaign_name}</strong><span className="mt-1 block text-[11px] text-[var(--muted-foreground)]">{row.client_name} · {format(parseISO(row.period_start), "dd/MM/yyyy")} a {format(parseISO(row.period_end), "dd/MM/yyyy")} · {formatCurrency(row.spend)} · {row.leads} leads</span></span><div className="grid grid-cols-2 gap-2 sm:flex"><button type="button" onClick={() => onEdit(row)} className="flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 font-medium text-[var(--text-body)] transition hover:bg-[var(--hover)] hover:text-[var(--text-title)]" aria-label={`Editar campanha ${row.campaign_name}`}><Pencil size={14} />Editar</button><button type="button" onClick={() => void onDelete(row)} className="flex items-center justify-center gap-1.5 rounded-lg border border-red-500/20 px-3 py-2 font-medium text-red-400 transition hover:bg-red-500/10" aria-label={`Excluir campanha ${row.campaign_name}`}><Trash2 size={14} />Excluir</button></div></div>)}</div></div>}
  </section>;
}

function PrimaryMetricCard({ label, value, icon }: { label: string; value: string; icon: ReactNode }) {
  return (
    <div className="relative min-w-0 overflow-hidden rounded-2xl bg-[#c9ced1] p-5 text-[#08090a] shadow-[0_14px_34px_rgba(0,0,0,.16)] sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[.08em] text-[#454c50]">{label}</p>
          <p className="mt-3 truncate text-2xl font-semibold tracking-tight sm:text-[28px]">{value}</p>
        </div>
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/10 text-[#202427] [&_svg]:size-[18px]">{icon}</span>
      </div>
    </div>
  );
}

function MetricCard({ label, value, description, icon, accent }: { label: string; value: string; description?: string; icon: ReactNode; accent: string }) {
  return (
    <div className="relative min-w-0 overflow-hidden rounded-2xl border p-4 sm:p-5" style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
      <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />
      <span className="absolute -right-6 -top-6 h-20 w-20 rounded-full blur-2xl" style={{ background: accent, opacity: 0.14 }} />
      <div className="relative flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold tracking-tight sm:text-2xl">{value}</p>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">{label}</p>
          {description && <p className="mt-2 text-[10px] leading-4 text-[var(--muted-foreground)]">{description}</p>}
        </div>
        <span className="rounded-xl p-2 [&_svg]:size-4" style={{ color: accent, background: `${accent}16` }}>{icon}</span>
      </div>
    </div>
  );
}

function ChartCard({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="relative overflow-hidden rounded-2xl border p-4 sm:p-5" style={{ background: "var(--glass-bg-soft)", borderColor: "var(--glass-border)" }}>
      <div className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-[#27a3ff]/10 blur-3xl" />
      <h2 className="relative text-sm font-semibold">{title}</h2>
      <p className="relative mb-4 text-xs text-[var(--muted-foreground)]">{description}</p>
      <div className="relative">{children}</div>
    </section>
  );
}
