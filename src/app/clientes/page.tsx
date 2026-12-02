"use client";
import { ManagementModuleNavigation } from "@/components/financeiro/ManagementModuleNavigation";

import { Suspense, useEffect, useState, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { LayoutGrid, HeartPulse, Star, BadgeDollarSign, ClipboardCheck } from "lucide-react";
import { Header } from "@/components/layout/Header";
import { ClientesRentabilidade } from "@/components/financeiro/ClientesRentabilidade";
import { SaudeOperacao } from "@/components/financeiro/SaudeOperacao";
import { ContractsModule } from "@/components/clientes/ContractsModule";
import { NpsModule } from "@/components/clientes/NpsModule";
import { CommercialAnalysisModule } from "@/components/clientes/CommercialAnalysisModule";
import { MarketingVgvModule } from "@/components/marketing/MarketingVgvModule";
import { FinancialPrivacyButton } from "@/components/ui/FinancialPrivacyButton";
import { useFinancialPrivacyStore } from "@/store/financial-privacy";
import { periodLabel, periodMonth, presetPeriod, type FinancialPeriod } from "@/lib/financeiro/period";

// ─────────────────────────────────────────────────────────────────────────────
// Clientes Page — Hub completo da carteira
// ─────────────────────────────────────────────────────────────────────────────

type TabId = "contratos" | "visao_geral" | "vgv" | "analise_comercial" | "saude" | "nps";

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: "visao_geral", label: "Visão Geral", icon: <LayoutGrid size={15} /> },
  { id: "contratos", label: "Contratos", icon: <ClipboardCheck size={15} /> },
  { id: "vgv", label: "VGV", icon: <BadgeDollarSign size={15} /> },
  { id: "analise_comercial", label: "Análise Comercial", icon: <ClipboardCheck size={15} /> },
  { id: "saude",       label: "Saúde",       icon: <HeartPulse size={15} /> },
  { id: "nps",         label: "NPS",         icon: <Star size={15} /> },
];

const MONTH_NAMES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export default function ClientesPage() {
  return <Suspense fallback={null}><ClientesPageInner /></Suspense>;
}

function ClientesPageInner() {
  const searchParams = useSearchParams();
  const valuesHidden = useFinancialPrivacyStore((state) => state.valuesHidden);
  void valuesHidden;
  const [activeTab, setActiveTab] = useState<TabId>("visao_geral");
  const [period, setPeriod] = useState<FinancialPeriod>(() => presetPeriod("mes"));
  const { year, month } = periodMonth(period);

  // Segue a aba do link (o menu por áreas abre abas desta página sem recarregá-la).
  useEffect(() => {
    const params = searchParams;
    const requestedTab = params.get("tab");
    if (requestedTab === "contratos" || requestedTab === "vgv" || requestedTab === "analise_comercial" || requestedTab === "saude" || requestedTab === "nps") setActiveTab(requestedTab);
    if (requestedTab === "area_clientes") setActiveTab(params.get("area") === "analise_comercial" ? "analise_comercial" : "vgv");
    if (!requestedTab) setActiveTab("visao_geral");
  }, [searchParams]);

  const subtitle = useMemo(() => {
    const tab = TABS.find(t => t.id === activeTab);
    if (activeTab === "contratos") return "Modelos, documentos e assinaturas dos seus clientes";
    if (activeTab === "vgv") return "Vendas, campanhas e retorno do investimento";
    if (activeTab === "analise_comercial") return "Feedback dos corretores e inteligência comercial";
    if (activeTab === "visao_geral") return `${tab?.label} · ${periodLabel(period)}`;
    return `${tab?.label} · ${MONTH_NAMES[month - 1]} ${year}`;
  }, [activeTab, month, year, period]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6">
      <h1 className="sr-only md:hidden">Clientes</h1>
      <div className="hidden md:block"><Header title="Clientes" subtitle={subtitle} actions={<FinancialPrivacyButton />} /></div>

      <ManagementModuleNavigation label="Navegação de Clientes" tabs={TABS} value={activeTab} onChange={setActiveTab} period={period} onPeriodChange={setPeriod} hidePeriod={["contratos", "vgv", "analise_comercial"].includes(activeTab)} />

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ y: 8 }}
          animate={{ y: 0 }}
          exit={{ y: -8 }}
          transition={{ duration: 0.2 }}
          className="pb-8"
        >
          {activeTab === "contratos" && <ContractsModule />}
          {activeTab === "visao_geral" && <ClientesRentabilidade period={period} />}
          {activeTab === "vgv" && <MarketingVgvModule embedded />}
          {activeTab === "analise_comercial" && <CommercialAnalysisModule />}
          {activeTab === "saude"       && <SaudeOperacao year={year} month={month} />}
          {activeTab === "nps"         && <NpsModule year={year} month={month} />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
