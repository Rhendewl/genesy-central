"use client";

import { DateInput } from "@/components/ui/DateInput";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { endOfMonth, format, startOfMonth } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, Check, FileDown, ImagePlus, Kanban, LoaderCircle, Lock, Megaphone, RefreshCw, Trash2, TrendingUp, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { createTrafficReportPdfBlob, saveTrafficReportPdf } from "@/lib/traffic-report-pdf";
import type { TrafficReportFileHandle } from "@/lib/traffic-report-pdf";
import { deliverPdfBlob } from "@/lib/pdf-delivery";
import { defaultTrafficReportCampaignIds, trafficReportFilename, type TrafficReportCampaignOption } from "@/lib/traffic-report";
import { createPerformanceReportPdfBlob } from "@/lib/performance-report-pdf";
import { extractDevelopmentName } from "@/lib/clientes/commercial-intelligence";
import { COMISSAO_PADRAO, montarRetorno, performanceReportFilename } from "@/lib/performance-report";
import { Button } from "@/components/ui/button";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { SearchPicker } from "@/components/ui/SearchPicker";
import { useAgencyClients } from "@/hooks/useAgencyClients";
import type { AdPlatformAccount } from "@/types";
import type { TrafficReportData } from "@/types/traffic-report";
import type { CrmRelatorio, EstrategiaRelatorio, PipelineOpcao, VersaoRelatorio } from "@/types/performance-report";

type Fontes = "trafego" | "crm";
const PREFERENCIA = "trafego:relatorio";
const chaveDaCapa = (clientId: string, accountId: string, empreendimento: string) => `trafego:relatorio:capa:${clientId || accountId}:${empreendimento}`;
const ler = (chave: string) => { try { return window.localStorage.getItem(chave); } catch { return null; } };
const guardar = (chave: string, valor: string | null) => { try { if (valor) window.localStorage.setItem(chave, valor); else window.localStorage.removeItem(chave); } catch { /* sem espaço ou bloqueado: vale só agora */ } };

/** Reduz a foto antes de guardar: o PDF usa 1400 px de largura. */
async function reduzirFoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 1400 / img.naturalWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * escala); canvas.height = Math.round(img.naturalHeight * escala);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.84);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Opcao({ ativa, onClick, icon, titulo, texto, disabled }: { ativa: boolean; onClick: () => void; icon: ReactNode; titulo: string; texto: string; disabled?: boolean }) {
  return <button type="button" role="radio" aria-checked={ativa} disabled={disabled} onClick={onClick} className="flex min-h-[76px] items-start gap-3 rounded-2xl border p-3 text-left transition-colors hover:bg-[var(--hover)]" style={{ borderColor: ativa ? "var(--choice-active-border)" : "var(--glass-border)", background: ativa ? "var(--choice-active-bg)" : undefined }}>
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--hover)] text-[var(--text-title)]">{icon}</span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-[var(--text-title)]">{titulo}</span><span className="mt-0.5 block text-[11px] leading-4 text-[var(--muted-foreground)]">{texto}</span></span>
    <span className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border ${ativa ? "border-[var(--text-title)]" : "border-[var(--glass-border)]"}`}>{ativa && <span className="h-2 w-2 rounded-full bg-[var(--text-title)]" />}</span>
  </button>;
}

function Item({ marcado, onChange, nome, detalhe }: { marcado: boolean; onChange: () => void; nome: string; detalhe: string }) {
  return <label className="relative flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2.5 py-2 transition hover:bg-[var(--hover)]">
    <input type="checkbox" checked={marcado} onChange={onChange} className="peer sr-only" />
    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--primary)] ${marcado ? "border-[var(--primary)] bg-[var(--primary)] text-white" : "border-[var(--glass-border)] text-transparent"}`}><Check size={12} strokeWidth={3} /></span>
    <span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium text-[var(--text-title)]">{nome}</span><span className="mt-0.5 block text-[10px] text-[var(--muted-foreground)]">{detalhe}</span></span>
  </label>;
}

export function TrafficReportGenerator({ accounts, selectedAccountId, year, month }: { accounts: AdPlatformAccount[]; selectedAccountId: string | null; year: number; month: number }) {
  const [open, setOpen] = useState(false);
  const [clientId, setClientId] = useState("");
  const [accountId, setAccountId] = useState("");
  const [since, setSince] = useState("");
  const [until, setUntil] = useState("");
  const [loading, setLoading] = useState(false);
  const [campaignsLoading, setCampaignsLoading] = useState(false);
  const [campaignsRefreshing, setCampaignsRefreshing] = useState(false);
  const [campaignRevision, setCampaignRevision] = useState(0);
  const [campaignsError, setCampaignsError] = useState("");
  const [campaignOptions, setCampaignOptions] = useState<TrafficReportCampaignOption[]>([]);
  const [selectedCampaignIds, setSelectedCampaignIds] = useState<string[]>([]);
  const [fontes, setFontes] = useState<Fontes>("trafego");
  const [versao, setVersao] = useState<VersaoRelatorio>("cliente");
  const [pipelines, setPipelines] = useState<PipelineOpcao[]>([]);
  const [pipelineIds, setPipelineIds] = useState<string[]>([]);
  const [pipelinesLoading, setPipelinesLoading] = useState(false);
  const [pipelinesError, setPipelinesError] = useState("");
  const [vendasTexto, setVendasTexto] = useState("");
  const [vgv, setVgv] = useState(0);
  const [comissaoTexto, setComissaoTexto] = useState(String(COMISSAO_PADRAO));
  const [capa, setCapa] = useState<string | null>(null);
  const { clients: agencyClients, isLoading: clientsLoading } = useAgencyClients();
  const clients = useMemo(() => {
    const available = new Map(agencyClients.map((client) => [client.id, { id: client.id, name: client.name }]));
    accounts.forEach((account) => {
      if (account.client_id && account.client && !available.has(account.client_id)) {
        available.set(account.client_id, { id: account.client_id, name: account.client.name });
      }
    });
    return Array.from(available.values()).sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [accounts, agencyClients]);
  const connectedAccounts = accounts.filter((account) => account.platform === "meta" && account.status === "connected");
  const clientAccounts = connectedAccounts.filter((account) => account.client_id === clientId);

  useEffect(() => {
    const monthDate = new Date(year, month - 1, 1);
    const today = new Date();
    const monthEnd = endOfMonth(monthDate);
    setSince(format(startOfMonth(monthDate), "yyyy-MM-dd"));
    setUntil(format(monthEnd > today ? today : monthEnd, "yyyy-MM-dd"));
  }, [month, year]);

  useEffect(() => {
    if (!open) return;
    const selected = connectedAccounts.find((account) => account.id === selectedAccountId) ?? connectedAccounts[0];
    setClientId(selected?.client_id ?? "");
    setAccountId(selected?.id ?? "");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedAccountId]);

  useEffect(() => {
    if (!open || (!clientId && !accountId) || !since || !until) {
      setCampaignOptions([]);
      setSelectedCampaignIds([]);
      setCampaignsError("");
      setCampaignsLoading(false);
      return;
    }
    const controller = new AbortController();
    const loadCampaigns = async () => {
      setCampaignsLoading(true);
      setCampaignsError("");
      try {
        const params = new URLSearchParams({ since, until, campaign_options: "1" });
        if (clientId) params.set("client_id", clientId);
        if (accountId) params.set("platform_account_id", accountId);
        const response = await fetch(`/api/trafego/report?${params}`, { signal: controller.signal });
        const json = await response.json() as { campaigns?: TrafficReportCampaignOption[]; error?: string };
        if (!response.ok) throw new Error(json.error ?? "Não foi possível carregar as campanhas");
        const options = json.campaigns ?? [];
        setCampaignOptions(options);
        setSelectedCampaignIds(defaultTrafficReportCampaignIds(options));
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setCampaignOptions([]);
        setSelectedCampaignIds([]);
        setCampaignsError(error instanceof Error ? error.message : "Não foi possível carregar as campanhas");
      } finally {
        if (!controller.signal.aborted) setCampaignsLoading(false);
      }
    };
    void loadCampaigns();
    return () => controller.abort();
  }, [accountId, clientId, open, since, until, campaignRevision]);

  // Lembra a última escolha de quem gera e a foto de capa de cada cliente (só neste navegador).
  useEffect(() => {
    if (!open) return;
    const [f, v] = (ler(PREFERENCIA) ?? "").split("|");
    setFontes(f === "crm" ? "crm" : "trafego");
    setVersao(v === "genesy" ? "genesy" : "cliente");
    const html = document.documentElement, antes = html.style.overflow;
    html.style.overflow = "hidden";
    return () => { html.style.overflow = antes; };
  }, [open]);
  useEffect(() => {
    if (!open || loading) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.defaultPrevented) setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, loading]);
  // A foto é do empreendimento: com campanhas de um só, ela volta sozinha na próxima vez.
  const empreendimento = useMemo(() => {
    const nomes = new Set(campaignOptions.filter((campaign) => selectedCampaignIds.includes(campaign.id)).map((campaign) => (extractDevelopmentName(campaign.name) ?? campaign.name).toLocaleLowerCase("pt-BR")));
    return nomes.size === 1 ? Array.from(nomes)[0] : "varios";
  }, [campaignOptions, selectedCampaignIds]);
  useEffect(() => { setCapa(open && (clientId || accountId) ? ler(chaveDaCapa(clientId, accountId, empreendimento)) : null); }, [open, clientId, accountId, empreendimento]);

  function escolher(f: Fontes, v: VersaoRelatorio) {
    setFontes(f); setVersao(v);
    guardar(PREFERENCIA, `${f}|${v}`);
  }

  async function trocarCapa(file: File | undefined) {
    if (!file) return;
    try {
      const foto = await reduzirFoto(file);
      setCapa(foto);
      guardar(chaveDaCapa(clientId, accountId, empreendimento), foto);
    } catch {
      toast.error("Não foi possível abrir esta imagem. Use JPG, PNG ou WebP.");
    }
  }

  // Quais pipelines receberam leads das campanhas marcadas. As que receberam já vêm marcadas.
  const campanhasMarcadas = selectedCampaignIds.join(",");
  useEffect(() => {
    setPipelines([]); setPipelineIds([]); setPipelinesError("");
    if (!open || fontes !== "crm" || !campanhasMarcadas || !since || !until) { setPipelinesLoading(false); return; }
    const controller = new AbortController();
    setPipelinesLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/trafego/report/completo", { method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal, body: JSON.stringify({ acao: "opcoes", campaignIds: campanhasMarcadas.split(","), since, until }) });
        const json = await response.json() as { pipelines?: PipelineOpcao[]; error?: string };
        if (!response.ok) throw new Error(json.error ?? "Não foi possível carregar as pipelines");
        const lista = json.pipelines ?? [];
        setPipelines(lista);
        setPipelineIds(lista.filter((pipeline) => pipeline.leads > 0).map((pipeline) => pipeline.id));
      } catch (error) {
        if (controller.signal.aborted) return;
        setPipelinesError(error instanceof Error ? error.message : "Não foi possível carregar as pipelines");
      } finally {
        if (!controller.signal.aborted) setPipelinesLoading(false);
      }
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, fontes, campanhasMarcadas, since, until]);

  // Vendas digitadas são deste relatório: trocar conta, cliente ou período limpa os campos.
  useEffect(() => { setVendasTexto(""); setVgv(0); setComissaoTexto(String(COMISSAO_PADRAO)); }, [open, clientId, accountId, since, until]);
  const informado = vendasTexto ? { vendas: Number(vendasTexto), vgv } : null;
  const comissaoPct = Number(comissaoTexto.replace(",", ".")) || 0;
  const noCrm = pipelines.filter((pipeline) => pipelineIds.includes(pipeline.id)).reduce((soma, pipeline) => ({ vendas: soma.vendas + pipeline.vendas, valorVendido: soma.valorVendido + pipeline.valorVendido, vendasSemValor: 0 }), { vendas: 0, valorVendido: 0, vendasSemValor: 0 });
  const investimento = campaignOptions.filter((campaign) => selectedCampaignIds.includes(campaign.id)).reduce((soma, campaign) => soma + campaign.spend, 0);
  const previa = montarRetorno({ investimento, crm: fontes === "crm" ? noCrm : null, informado, comissaoPct });
  const faltaQuantidade = vgv > 0 && !vendasTexto;
  const reais = (valor: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);

  // O relatório de uma página, só com tráfego e sem vendas, continua sendo o de sempre.
  const simples = fontes === "trafego" && versao === "cliente" && !informado?.vendas;
  const comReceberam = pipelines.filter((pipeline) => pipeline.leads > 0).length;

  async function refreshCampaigns() {
    const targets = accountId ? connectedAccounts.filter((account) => account.id === accountId) : clientAccounts;
    if (!targets.length || campaignsRefreshing) return;
    setCampaignsRefreshing(true);
    try {
      await Promise.all(targets.map(async (account) => {
        const response = await fetch("/api/meta/sync", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ platformAccountId: account.id, since, until }),
        });
        const json = await response.json() as { error?: string };
        if (!response.ok) throw new Error(json.error ?? "Não foi possível atualizar as campanhas");
      }));
      setCampaignRevision((revision) => revision + 1);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível atualizar as campanhas");
    } finally {
      setCampaignsRefreshing(false);
    }
  }

  async function generate() {
    if ((!clientId && !accountId) || !since || !until) return toast.error("Selecione uma conta ou cliente e o período");
    let fileHandle: TrafficReportFileHandle | null = null;
    const clientName = clients.find((client) => client.id === clientId)?.name ?? connectedAccounts.find((account) => account.id === accountId)?.account_name ?? "Tráfego pago";
    const filename = simples ? trafficReportFilename(clientName, since, until) : performanceReportFilename(clientName, versao, since, until);
    const showSaveFilePicker = (window as Window & { showSaveFilePicker?: (options: { suggestedName: string; types: Array<{ description: string; accept: Record<string, string[]> }> }) => Promise<TrafficReportFileHandle> }).showSaveFilePicker;
    if (showSaveFilePicker) {
      try {
        fileHandle = await showSaveFilePicker.call(window, {
          suggestedName: filename,
          types: [{ description: "Relatório PDF", accept: { "application/pdf": [".pdf"] } }],
        });
      } catch (pickerError) {
        if (pickerError instanceof DOMException && pickerError.name === "AbortError") return;
        fileHandle = null;
      }
    }
    setLoading(true);
    try {
      const accountsToSync = accountId
        ? connectedAccounts.filter((account) => account.id === accountId)
        : clientAccounts.filter((account) => account.status === "connected");
      const syncResults = await Promise.all(accountsToSync.map(async (account) => {
        const response = await fetch("/api/meta/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ platformAccountId: account.id, since, until }),
        });
        const json = await response.json() as { error?: string };
        return response.ok ? null : (json.error ?? `Falha ao atualizar ${account.account_name}`);
      }));
      const syncError = syncResults.find(Boolean);
      if (syncError) throw new Error(`A Meta não pôde ser atualizada: ${syncError}`);

      const params = new URLSearchParams({ since, until });
      if (clientId) params.set("client_id", clientId);
      if (accountId) params.set("platform_account_id", accountId);
      selectedCampaignIds.forEach((campaignId) => params.append("campaign_id", campaignId));
      const response = await fetch(`/api/trafego/report?${params}`);
      const json = await response.json() as { report?: TrafficReportData; error?: string };
      if (!response.ok || !json.report) throw new Error(json.error ?? "Não foi possível gerar o relatório");
      if (simples && fileHandle) {
        await saveTrafficReportPdf(json.report, fileHandle);
        toast.success("Relatório salvo em PDF");
        setOpen(false);
        return;
      }
      let blob: Blob;
      if (simples) blob = await createTrafficReportPdfBlob(json.report);
      else {
        const completo = await fetch("/api/trafego/report/completo", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ acao: "relatorio", versao, campaignIds: selectedCampaignIds, pipelineIds: fontes === "crm" ? pipelineIds : [], since, until }),
        });
        const extra = await completo.json() as { crm?: CrmRelatorio | null; estrategia?: EstrategiaRelatorio | null; avisos?: string[]; error?: string };
        if (!completo.ok) throw new Error(extra.error ?? "Não foi possível cruzar os dados do CRM");
        extra.avisos?.forEach((aviso) => toast.warning(aviso));
        const crm = extra.crm ?? null;
        const retorno = montarRetorno({ investimento: json.report.metrics.spend, crm, informado, comissaoPct });
        blob = await createPerformanceReportPdfBlob({ versao, trafego: json.report, crm, retorno, estrategia: extra.estrategia ?? null }, capa);
      }
      if (fileHandle) {
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        toast.success("Relatório salvo em PDF");
      } else {
        const result = await deliverPdfBlob(blob, filename, `Relatório · ${clientName}`);
        if (result === "cancelled") return;
        toast.success(result === "shared" ? "Relatório pronto para salvar ou compartilhar" : "Relatório baixado em PDF");
      }
      setOpen(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível gerar o relatório");
    } finally {
      setLoading(false);
    }
  }

  return <>
    <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#d0d1d6] bg-[linear-gradient(120deg,#e7e8eb,#adb1b9)] px-[18px] py-3 text-sm font-semibold text-[#15171b] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#adb1b9]" title="Gerar relatório de tráfego pago, com ou sem CRM"><FileDown size={14} /><span className="hidden sm:inline">Gerar relatório</span><span className="sm:hidden">Relatório</span></button>
    {typeof document !== "undefined" && createPortal(<AnimatePresence>{open && <motion.div className="lc-modal-backdrop fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.currentTarget === event.target && !loading) setOpen(false); }}>
      <motion.section role="dialog" aria-modal="true" aria-labelledby="traffic-report-title" initial={{ opacity: 0, y: 14, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: .98 }} className="lc-modal-panel flex h-[min(820px,calc(100dvh-24px))] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border">
        <div className="flex shrink-0 items-start justify-between gap-4 border-b p-5" style={{ borderColor: "var(--glass-border)" }}><div><h2 id="traffic-report-title" className="text-lg font-semibold text-[var(--text-title)]">Gerar relatório</h2><p className="mt-1 text-xs leading-5 text-[var(--muted-foreground)]">Escolha os dados, para quem é e as campanhas.</p></div><button type="button" disabled={loading} onClick={() => setOpen(false)} aria-label="Fechar" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border text-[var(--icon)]"><X size={15} /></button></div>
        <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain p-5 [&>*]:shrink-0">
          <div role="radiogroup" aria-label="Dados do relatório"><p className="mb-2 text-xs font-medium">O que entra</p><div className="grid gap-2 sm:grid-cols-2">
            <Opcao ativa={fontes === "trafego"} disabled={loading} onClick={() => escolher("trafego", versao)} icon={<Megaphone size={15} />} titulo="Só tráfego pago" texto="Para quem não usa o nosso CRM." />
            <Opcao ativa={fontes === "crm"} disabled={loading} onClick={() => escolher("crm", versao)} icon={<Kanban size={15} />} titulo="Tráfego pago + CRM" texto="Cruza a campanha com reuniões, reservas e vendas." />
          </div></div>
          <div role="radiogroup" aria-label="Versão do relatório"><p className="mb-2 text-xs font-medium">Para quem é</p><div className="grid gap-2 sm:grid-cols-2">
            <Opcao ativa={versao === "cliente"} disabled={loading} onClick={() => escolher(fontes, "cliente")} icon={<UserRound size={15} />} titulo="Cliente" texto="Só o essencial: custos, leads e retorno. Sem criativos nem públicos." />
            <Opcao ativa={versao === "genesy"} disabled={loading} onClick={() => escolher(fontes, "genesy")} icon={<Lock size={15} />} titulo="Genesy" texto="Completo, de uso interno: criativos, dias, idades e próximos passos." />
          </div></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><p className="mb-1.5 text-xs font-medium">Conta de anúncios</p><SearchPicker aria-label="Conta de anúncios" value={accountId} onChange={setAccountId} placeholder="Selecionar conta" allOption={clientId ? { label: "Todas as contas do cliente", value: "" } : undefined} searchPlaceholder="Buscar conta…" items={connectedAccounts.map((account) => ({ id: account.id, label: account.account_name }))} /></div>
            <div><p className="mb-1.5 text-xs font-medium">Cliente (opcional)</p><SearchPicker aria-label="Cliente do relatório" value={clientId} onChange={setClientId} disabled={clientsLoading && !clients.length} allOption={{ label: "Usar nome da conta", value: "" }} searchPlaceholder="Buscar cliente…" items={clients.map((client) => ({ id: client.id, label: client.name }))} /></div>
            <label><span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium"><CalendarDays size={13} />Início</span><DateInput popupZIndex={10010} type="date" value={since} max={until || format(new Date(), "yyyy-MM-dd")} onChange={(event) => setSince(event.target.value)} className="lc-form-control min-h-11 w-full rounded-xl px-3" /></label>
            <label><span className="mb-1.5 flex items-center gap-1.5 text-xs font-medium"><CalendarDays size={13} />Fim</span><DateInput popupZIndex={10010} type="date" value={until} min={since} max={format(new Date(), "yyyy-MM-dd")} onChange={(event) => setUntil(event.target.value)} className="lc-form-control min-h-11 w-full rounded-xl px-3" /></label>
          </div>
          <section className="overflow-hidden rounded-2xl border" style={{ borderColor: "var(--glass-border)", background: "var(--glass-bg-soft)" }}>
            <div className="flex flex-wrap items-center gap-2 border-b px-3.5 py-3" style={{ borderColor: "var(--glass-border)" }}>
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--hover)] text-[var(--primary)]"><Megaphone size={14} /></span>
              <div className="min-w-0 flex-1"><p className="text-xs font-semibold text-[var(--text-title)]">Campanhas do relatório</p><p className="text-[10px] text-[var(--muted-foreground)]">{campaignsLoading ? "Carregando campanhas do período…" : `${selectedCampaignIds.length} de ${campaignOptions.length} selecionadas`}</p></div>
              {!campaignsLoading && campaignOptions.length > 0 && <div className="flex items-center gap-1 text-[10px]"><button type="button" onClick={() => setSelectedCampaignIds(defaultTrafficReportCampaignIds(campaignOptions))} className="rounded-lg px-2 py-1.5 text-[var(--text-body)] hover:bg-[var(--hover)]" title="Inclui formulários e conversas iniciadas atribuídas pela Meta">Com leads</button><button type="button" onClick={() => setSelectedCampaignIds(campaignOptions.map((campaign) => campaign.id))} className="rounded-lg px-2 py-1.5 text-[var(--text-body)] hover:bg-[var(--hover)]">Todas</button><button type="button" onClick={() => setSelectedCampaignIds([])} className="rounded-lg px-2 py-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)]">Limpar</button></div>}
            </div>
            <div className="flex items-center justify-between gap-2 border-b px-3.5 py-2" style={{ borderColor: "var(--glass-border)" }}><p className="text-[10px] text-[var(--muted-foreground)]">Todas as campanhas da conta; valores do período escolhido.</p><button type="button" disabled={campaignsRefreshing || campaignsLoading || (!accountId && !clientId)} onClick={() => void refreshCampaigns()} className="flex shrink-0 items-center gap-1.5 text-[10px] text-[#4a8fd4] disabled:opacity-40"><RefreshCw size={12} className={campaignsRefreshing ? "animate-spin" : ""} />{campaignsRefreshing ? "Atualizando…" : "Atualizar campanhas"}</button></div>
            <div className="max-h-52 overflow-y-auto p-2">
              {campaignsLoading ? <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--muted-foreground)]"><LoaderCircle size={15} className="animate-spin" />Buscando campanhas</div>
                : campaignsError ? <p className="px-2 py-6 text-center text-xs leading-5 text-red-400">{campaignsError}</p>
                : campaignOptions.length === 0 ? <p className="px-2 py-6 text-center text-xs leading-5 text-[var(--muted-foreground)]">Nenhuma campanha importada. Clique em Atualizar campanhas para buscar na Meta.</p>
                : campaignOptions.map((campaign) => <Item key={campaign.id} marcado={selectedCampaignIds.includes(campaign.id)} onChange={() => setSelectedCampaignIds((current) => current.includes(campaign.id) ? current.filter((id) => id !== campaign.id) : [...current, campaign.id])} nome={campaign.name} detalhe={`${campaign.leads.toLocaleString("pt-BR")} leads · ${new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(campaign.spend)}`} />)}
            </div>
          </section>
          {fontes === "crm" && <section className="overflow-hidden rounded-2xl border" style={{ borderColor: "var(--glass-border)", background: "var(--glass-bg-soft)" }}>
            <div className="flex flex-wrap items-center gap-2 border-b px-3.5 py-3" style={{ borderColor: "var(--glass-border)" }}>
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--hover)] text-[var(--primary)]"><Kanban size={14} /></span>
              <div className="min-w-0 flex-1"><p className="text-xs font-semibold text-[var(--text-title)]">Pipelines do CRM</p><p className="text-[10px] text-[var(--muted-foreground)]">{pipelinesLoading ? "Procurando os leads destas campanhas…" : !selectedCampaignIds.length ? "Marque ao menos uma campanha" : comReceberam ? `${comReceberam === 1 ? "1 pipeline recebeu" : `${comReceberam} pipelines receberam`} leads destas campanhas no período` : "Nenhuma pipeline recebeu leads destas campanhas no período"}</p></div>
            </div>
            <div className="max-h-52 overflow-y-auto p-2">
              {pipelinesLoading ? <div className="flex items-center justify-center gap-2 py-8 text-xs text-[var(--muted-foreground)]"><LoaderCircle size={15} className="animate-spin" />Cruzando com o CRM</div>
                : pipelinesError ? <p className="px-2 py-6 text-center text-xs leading-5 text-red-400">{pipelinesError}</p>
                : pipelines.map((pipeline) => <Item key={pipeline.id} marcado={pipelineIds.includes(pipeline.id)} onChange={() => setPipelineIds((current) => current.includes(pipeline.id) ? current.filter((id) => id !== pipeline.id) : [...current, pipeline.id])} nome={pipeline.nome} detalhe={pipeline.leads ? `${pipeline.leads.toLocaleString("pt-BR")} ${pipeline.leads === 1 ? "lead destas campanhas" : "leads destas campanhas"}` : "Sem leads destas campanhas"} />)}
            </div>
          </section>}
          <section className="rounded-2xl border p-3.5" style={{ borderColor: "var(--glass-border)", background: "var(--glass-bg-soft)" }}>
            <div className="flex items-center gap-2"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--hover)] text-[var(--primary)]"><TrendingUp size={14} /></span>
              <div className="min-w-0 flex-1"><p className="text-xs font-semibold text-[var(--text-title)]">Vendas do período</p><p className="text-[10px] leading-4 text-[var(--muted-foreground)]">{fontes === "crm" ? `No CRM: ${pipelinesLoading ? "buscando…" : `${noCrm.vendas} ${noCrm.vendas === 1 ? "venda" : "vendas"}${noCrm.valorVendido ? `, ${reais(noCrm.valorVendido)}` : ""}`}. Preencha o total só se estiver desatualizado: ele substitui o do CRM.` : "Opcional. Preencha o total para mostrar VGV, comissão e ROAS."}</p></div></div>
            <div className="mt-3 grid grid-cols-[1fr_1fr] gap-3 sm:grid-cols-[110px_1fr_110px]">
              <label><span className="mb-1.5 block text-[11px] font-medium">Quantidade</span><input inputMode="numeric" value={vendasTexto} disabled={loading} placeholder={fontes === "crm" ? String(noCrm.vendas) : "0"} onChange={(event) => setVendasTexto(event.target.value.replace(/\D/g, "").slice(0, 4))} className="lc-form-control min-h-11 w-full rounded-xl px-3 text-sm" /></label>
              <label className="order-last col-span-2 sm:order-none sm:col-span-1"><span className="mb-1.5 block text-[11px] font-medium">Valor total das vendas (VGV)</span><MoneyInput value={vgv} onChange={setVgv} disabled={loading} max={9_999_999_999.99} className="lc-form-control min-h-11" /></label>
              <label><span className="mb-1.5 block text-[11px] font-medium">Comissão (%)</span><input inputMode="decimal" value={comissaoTexto} disabled={loading} onChange={(event) => setComissaoTexto(event.target.value.replace(/[^\d.,]/g, "").slice(0, 5))} onBlur={() => { if (!comissaoTexto.trim()) setComissaoTexto(String(COMISSAO_PADRAO)); }} className="lc-form-control min-h-11 w-full rounded-xl px-3 text-sm" /></label>
            </div>
            {faltaQuantidade ? <p className="mt-2.5 text-[11px] text-red-400">Informe também a quantidade de vendas.</p>
              : comissaoPct > 100 ? <p className="mt-2.5 text-[11px] text-red-400">A comissão vai de 0 a 100%.</p>
              : previa && previa.vgv > 0 && investimento > 0 && comissaoPct > 0 && <p className="mt-2.5 text-[11px] leading-5 text-[var(--text-body)]">Comissão de {reais(previa.comissao)} · <strong className="font-semibold text-[var(--text-title)]">ROAS de {previa.roas.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}x</strong><br /><span className="text-[var(--muted-foreground)]">A cada R$ 1 em anúncios, voltaram {reais(previa.roas)} em comissão.</span></p>}
          </section>
          {!simples && <div className="flex flex-wrap items-center gap-3 rounded-2xl border p-3" style={{ borderColor: "var(--glass-border)", background: "var(--glass-bg-soft)" }}>
            <span className="grid h-12 w-20 shrink-0 place-items-center overflow-hidden rounded-lg bg-black bg-cover bg-center text-white/60" style={{ backgroundImage: `url(${capa ?? "/bg-genesy-dark.png"})` }} />
            <div className="min-w-0 flex-1"><p className="text-xs font-semibold text-[var(--text-title)]">Foto do empreendimento</p><p className="text-[10px] leading-4 text-[var(--muted-foreground)]">{capa ? "Vai na capa. Fica guardada neste navegador para o próximo relatório." : "Vai na capa. Sem foto, entra a capa da Genesy."}</p></div>
            <div className="flex w-full justify-end gap-2 sm:w-auto">{capa && <button type="button" disabled={loading} aria-label="Remover foto do empreendimento" onClick={() => { setCapa(null); guardar(chaveDaCapa(clientId, accountId, empreendimento), null); }} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border text-[var(--icon)]"><Trash2 size={14} /></button>}
            <label className="relative flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3 text-xs font-medium focus-within:ring-2 focus-within:ring-[var(--primary)]"><ImagePlus size={14} />{capa ? "Trocar" : "Enviar"}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={loading} className="sr-only" onChange={(event) => { void trocarCapa(event.target.files?.[0]); event.target.value = ""; }} /></label></div>
          </div>}
        </div>
        <div className="flex shrink-0 items-center justify-end gap-2 border-t p-4" style={{ borderColor: "var(--glass-border)" }}><button type="button" disabled={loading} onClick={() => setOpen(false)} className="h-[45px] rounded-xl border px-4 text-sm">Cancelar</button><Button type="button" size="lg" signature disabled={(!clientId && !accountId) || !since || !until || campaignsLoading || campaignsRefreshing || selectedCampaignIds.length === 0 || (fontes === "crm" && (pipelinesLoading || pipelineIds.length === 0)) || faltaQuantidade || comissaoPct > 100} loading={loading} loadingLabel="Gerando PDF..." onClick={() => void generate()} icon={<FileDown size={14} />}>Gerar relatório</Button></div>
      </motion.section>
    </motion.div>}</AnimatePresence>, document.body)}
  </>;
}
