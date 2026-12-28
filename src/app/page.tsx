"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import "@/components/layout/topo-celular.css";
import { FotoMenu } from "@/components/inicio/FotoMenu";
import { EVENTO_NOVA_TAREFA } from "@/components/inicio/atalhos";
import { NotificationBell, UserAvatarLink } from "@/components/dashboard-geral/DashboardHeaderActions";
import { Agenda } from "@/components/inicio/Agenda";
import { SUAVE } from "@/components/inicio/base";
import { Criar } from "@/components/inicio/Criar";
import { CustoPorLead, FunilDoMes, LeadsPorDia, ReceitaFixa } from "@/components/inicio/Graficos";
import { RitmoCard } from "@/components/inicio/RitmoCard";
import { MeuFunil, MinhasAreas, ParaAtender } from "@/components/inicio/PorArea";
import { Tarefas } from "@/components/inicio/Tarefas";
import { useEntradaLiberada } from "@/components/inicio/useEntradaLiberada";
import { FinancialPrivacyButton } from "@/components/ui/FinancialPrivacyButton";
import { TaskDetailPanel } from "@/components/workspace/TaskDetailPanel";
import { useCurrentMember } from "@/context/CurrentMemberContext";
import { useGideonSinais } from "@/hooks/useGideonSinais";
import { useGreeting } from "@/hooks/useGreeting";
import { useAnunciosDoInicio, useEtapasDoMes, useFinanceiroDoInicio, useMeuFunil } from "@/hooks/useInicio";
import { useLeads } from "@/hooks/useLeads";
import { useWorkspaceTasks } from "@/hooks/useWorkspaceTasks";
import { dedupeCanonicalLeads } from "@/lib/crm/lead-identity";
import { crmDate } from "@/lib/crm/operation-analytics";
import { analyzeSegments } from "@/lib/crm/origin-analytics";
import { diaDaSemana, diaDoLead, leadsPorDia } from "@/lib/inicio/resumo";
import "@/components/inicio/inicio.css";

// ─────────────────────────────────────────────────────────────────────────────
// Início — cabe em uma tela de notebook: números do mês em cima, tarefas no
// centro, agenda e anúncios ao lado. O detalhe de cada assunto fica no módulo.
// ─────────────────────────────────────────────────────────────────────────────

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const diaDeHoje = () => crmDate(new Date().toISOString());

export default function InicioPage() {
  const parado = useReducedMotion();
  const entrada = useEntradaLiberada();
  const { greeting, name, isLoading: carregandoNome } = useGreeting();
  const { member, isOwner, isLoading: carregandoPerfil } = useCurrentMember();

  // Vira o dia sozinho para quem deixa a tela aberta.
  const [hoje, setHoje] = useState(diaDeHoje);
  useEffect(() => {
    const timer = window.setInterval(() => setHoje(diaDeHoje()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // Nenhum cartão condicionado aparece antes do perfil, para não piscar e sumir.
  const pode = (chave: string) => !carregandoPerfil && (member?.permissions.includes(chave) ?? false);
  const admin = !carregandoPerfil && (isOwner === true || member?.role === "admin");
  // Números da empresa (leads, funil, receita, custo por lead): só administradores, e ainda conforme o módulo.
  const verCrm = admin && pode("crm");
  const verTrafego = admin && pode("trafego");
  const verFinanceiro = admin && pode("financeiro");

  // Quem não é administrador vê só o próprio trabalho, nas áreas liberadas para ele.
  const equipe = !carregandoPerfil && !admin;
  const meuCrm = equipe && pode("crm");
  const verTarefas = admin || pode("workspace");
  const acesso = useMemo(() => ({ isOwner, member }), [isOwner, member]);
  const meuFunil = useMeuFunil(meuCrm, member?.crm_pipeline_id ?? null);
  const etapasMinhas = useMemo(() => meuFunil.dados ?? [], [meuFunil.dados]);

  const tarefas = useWorkspaceTasks();
  const { sinais } = useGideonSinais(admin);
  const { leads, isLoading: carregandoLeads } = useLeads();
  const carregandoFunil = carregandoLeads || (!!member?.crm_pipeline_id && meuFunil.carregando);
  const etapas = useEtapasDoMes(verCrm, `${hoje.slice(0, 7)}-01`);
  const anuncios = useAnunciosDoInicio(verTrafego, hoje);
  const financeiro = useFinanceiroDoInicio(verFinanceiro, hoje);

  const unicos = useMemo(() => dedupeCanonicalLeads(leads), [leads]);
  const doMes = useMemo(() => unicos.filter(l => diaDoLead(l).slice(0, 7) === hoje.slice(0, 7)), [unicos, hoje]);
  const serie = useMemo(() => leadsPorDia(unicos, hoje), [unicos, hoje]);
  // Mesma conta da Análise do CRM: vale a etapa mais avançada por onde o lead passou.
  const funil = useMemo(() => {
    if (!etapas.dados || carregandoLeads) return null;
    const linha = analyzeSegments({ leads: doMes, stages: etapas.dados.etapas, history: etapas.dados.historico }, () => ({ key: "todos", name: "Todos", color: null })).rows[0];
    return { leads: doMes.length, marcadas: linha?.meetings ?? 0, feitas: linha?.meetingsHeld ?? 0, vendas: linha?.sales ?? 0 };
  }, [etapas.dados, carregandoLeads, doMes]);

  const [painel, setPainel] = useState<{ tarefa: string | null } | null>(null);
  const abrirTarefa = (tarefa: string | null) => setPainel({ tarefa });

  // "Criar tarefa" do dock do celular: evento quando já está aqui, ?nova=tarefa vindo de outra tela.
  useEffect(() => {
    const nova = () => setPainel({ tarefa: null });
    if (new URLSearchParams(window.location.search).get("nova") === "tarefa") {
      window.history.replaceState(null, "", "/");
      nova();
    }
    window.addEventListener(EVENTO_NOVA_TAREFA, nova);
    return () => window.removeEventListener(EVENTO_NOVA_TAREFA, nova);
  }, []);
  const mes = MESES[Number(hoje.slice(5, 7)) - 1];
  const recebimentos = useMemo(() => financeiro.dados?.recebimentos ?? [], [financeiro.dados]);

  if (!entrada) return <div className="min-h-dvh" />;

  return (
    <div className="inicio mx-auto max-w-[1360px] px-4 pb-4 pt-2 sm:px-6 md:pb-6 md:pt-5">
      <motion.header
        initial={parado ? false : { opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: SUAVE }}
        className="topo-celular relative z-30 mb-3.5 flex items-center gap-2 sm:gap-2.5"
      >
        <FotoMenu name={name} avatarUrl={member?.avatar_url ?? null} verConfiguracoes={admin || pode("configuracoes")} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[16px] font-semibold tracking-tight min-[390px]:text-[17px] md:text-2xl" style={{ color: "var(--text-title)" }}>
            {carregandoNome ? "Olá" : name ? `${greeting}, ${name}` : greeting}
          </h1>
          <p className="hidden truncate text-[13.5px] md:block" style={{ color: "var(--ini-texto-2)" }}>
            {diaDaSemana(hoje)}{["Domingo", "Sábado"].includes(diaDaSemana(hoje)) ? "" : "-feira"}, {Number(hoje.slice(8, 10))} de {mes}
          </p>
        </div>
        {admin && <FinancialPrivacyButton compact className="h-[38px] min-h-0 w-[38px] rounded-full px-0" />}
        <NotificationBell />
        {verTarefas && <Criar acesso={acesso} novaTarefa={() => abrirTarefa(null)} />}
        <span className="hidden md:block"><UserAvatarLink name={name} avatarUrl={member?.avatar_url ?? null} /></span>
      </motion.header>

      <div className="grid gap-3 sm:gap-4">
        {(verCrm || verFinanceiro) && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[1.7fr_1.25fr_1.15fr]">
            {verCrm && <LeadsPorDia total={doMes.length} serie={serie} mes={mes} carregando={carregandoLeads} ordem={0} className={`col-span-2 ${verFinanceiro ? "lg:col-span-1" : ""}`} />}
            {verCrm && <FunilDoMes funil={funil} ordem={1} className={verFinanceiro ? "" : "col-span-2 lg:col-span-1"} />}
            {verFinanceiro && <ReceitaFixa dados={financeiro.dados} erro={financeiro.erro} ordem={2} className={verCrm ? "" : "col-span-2 lg:col-span-1"} />}
          </div>
        )}

        {meuCrm && (
          <div className="grid gap-3 sm:gap-4 lg:grid-cols-[1.35fr_1fr]">
            <ParaAtender leads={unicos} etapas={etapasMinhas} carregando={carregandoFunil} ordem={0} />
            <MeuFunil leads={unicos} etapas={etapasMinhas} carregando={carregandoFunil} ordem={1} />
          </div>
        )}
        {equipe && !verTarefas && <MinhasAreas acesso={acesso} ordem={2} largo />}

        {verTarefas && <div className="grid grid-cols-1 gap-3 sm:gap-4 xl:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]">
          <Tarefas hook={tarefas} sinais={sinais} hoje={hoje} abrir={abrirTarefa} podeDisparar={admin} ordem={3} className="order-2 xl:order-1" />
          <div className="order-1 grid content-start gap-3 sm:gap-4 xl:order-2">
            <Agenda hoje={hoje} recebimentos={recebimentos} ordem={4} />
            {equipe && <MinhasAreas acesso={acesso} semRepetir={["tarefas", "calendario-equipe", "crm"]} ordem={5} />}
            {(admin || pode("ritmo")) && <RitmoCard ordem={6} />}
            {verTrafego && <CustoPorLead dados={anuncios.dados} carregando={anuncios.carregando} ordem={5} className="hidden xl:flex" />}
          </div>
          {verTrafego && <CustoPorLead dados={anuncios.dados} carregando={anuncios.carregando} ordem={5} className="order-3 xl:!hidden" />}
        </div>}
      </div>

      <AnimatePresence>
        {painel && <TaskDetailPanel presentation="modal" taskId={painel.tarefa} tasksHook={tarefas} onClose={() => setPainel(null)} />}
      </AnimatePresence>
    </div>
  );
}
