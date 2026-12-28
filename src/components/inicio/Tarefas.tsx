"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, Plus } from "lucide-react";
import { toast } from "sonner";
import type { GideonSinal } from "@/hooks/useGideonSinais";
import type { useWorkspaceTasks } from "@/hooks/useWorkspaceTasks";
import { alertaSemTarefa, linkDaTarefa, ocultarReais, partesDoAlerta, rotuloPrazo, separarTarefas } from "@/lib/inicio/resumo";
import { FINANCIAL_VALUE_MASK } from "@/store/financial-privacy";
import type { WorkspaceTask } from "@/types/workspace";
import { WORKSPACE_TASK_PRIORITIES } from "@/types/workspace";
import { Barra, Cartao, SUAVE, Titulo, useReais, Vazio } from "./base";

type Aba = "foco" | "antigas" | "depois";
const ABAS: Array<{ id: Aba; rotulo: string }> = [{ id: "foco", rotulo: "Em foco" }, { id: "antigas", rotulo: "Antigas" }, { id: "depois", rotulo: "Depois" }];
const VAZIO: Record<Aba, string> = {
  foco: "Nada atrasado nem vencendo nos próximos 7 dias.",
  antigas: "Nenhuma tarefa vencida há mais de 7 dias.",
  depois: "Nenhuma tarefa sem prazo ou para mais tarde.",
};
const COR = { atrasado: "var(--ini-atraso)", hoje: "var(--ini-atencao)", normal: "var(--ini-texto-2)" } as const;

interface Props {
  hook: ReturnType<typeof useWorkspaceTasks>;
  sinais: GideonSinal[];
  hoje: string;
  /** Abre a tarefa; null abre o formulário de tarefa nova. */
  abrir: (id: string | null) => void;
  podeDisparar: boolean;
  ordem: number;
  className?: string;
}

export function Tarefas({ hook, sinais, hoje, abrir, podeDisparar, ordem, className }: Props) {
  const parado = useReducedMotion();
  const { ocultos } = useReais();
  const [escolhida, setEscolhida] = useState<Aba>("foco");
  const grupos = useMemo(() => separarTarefas(hook.tasks, hoje), [hook.tasks, hoje]);
  const abas = ABAS.filter(a => a.id !== "depois" || grupos.depois.length > 0);
  const aba = abas.some(a => a.id === escolhida) ? escolhida : "foco";
  const sinalDaTarefa = useMemo(() => new Map(sinais.flatMap(s => (s.tarefa?.id ? [[s.tarefa.id, s] as const] : []))), [sinais]);
  const aviso = useMemo(
    () => alertaSemTarefa(sinais, new Set(hook.tasks.filter(t => t.status !== "concluido").map(t => t.id))),
    [sinais, hook.tasks],
  );
  const { total, completed, percent } = hook.completionStats;

  const concluir = async (id: string) => {
    const { error } = await hook.toggleComplete(id);
    if (error) toast.error(error);
  };

  const texto = (tarefa: WorkspaceTask) => {
    const sinal = sinalDaTarefa.get(tarefa.id);
    const link = sinal?.action_url?.startsWith("/") ? sinal.action_url : linkDaTarefa(tarefa.description);
    if (sinal) {
      const { titulo, onde } = partesDoAlerta(sinal.title);
      return { titulo, apoio: onde ?? sinal.detail, link };
    }
    const prioridade = WORKSPACE_TASK_PRIORITIES.find(p => p.id === tarefa.priority)?.label ?? "";
    const titulo = ocultos ? ocultarReais(tarefa.title, FINANCIAL_VALUE_MASK) : tarefa.title;
    // Tarefa criada pelo Gideon (tem link): "Atender hoje 1 lead novo em Fulano" vira título e lugar.
    const partes = link ? partesDoAlerta(titulo) : null;
    return { titulo: partes?.titulo ?? titulo, apoio: partes?.onde ?? `Prioridade ${prioridade.toLowerCase()}`, link };
  };

  const alerta = aviso ? partesDoAlerta(aviso.title) : null;
  // O disparo sai do número da Genesy: só faz sentido para os leads do funil próprio.
  const disparar = podeDisparar && aviso?.rule_code === "crm.leads_parados" && /genesy/i.test(alerta?.onde ?? "");

  return (
    <Cartao ordem={ordem} rotulo="Tarefas" className={`flex flex-col p-4 sm:p-5 sm:px-6 ${className ?? ""}`}>
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 sm:gap-x-3">
        <Titulo>Tarefas</Titulo>
        <div role="tablist" aria-label="Grupos de tarefas" className="flex gap-0.5">
          {abas.map(a => (
            <button key={a.id} type="button" role="tab" aria-selected={aba === a.id} onClick={() => setEscolhida(a.id)} className="ini-aba">
              {a.rotulo} {hook.isLoading ? "" : grupos[a.id].length}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => abrir(null)} className="ini-botao ml-auto !hidden sm:!inline-flex"><Plus size={15} />Nova tarefa</button>
      </div>

      <div className="mb-1 mt-2 flex items-center gap-3 text-[12.5px]" style={{ color: "var(--ini-texto-2)" }}>
        <Barra key={`${completed}-${total}`} fracao={percent / 100} altura={6} trilho atraso={0.3} />
        <span className="whitespace-nowrap">{completed} de {total} concluídas</span>
      </div>

      <div role="tabpanel" className="ini-lista flex h-[330px] flex-col sm:h-[346px] xl:h-auto xl:min-h-[346px] xl:flex-[1_1_0]">
        {hook.isLoading && [0, 1, 2, 3, 4].map(i => <span key={i} className="ini-esqueleto my-3 h-9 flex-none" />)}
        {!hook.isLoading && hook.error && grupos[aba].length === 0 && <Vazio>Não foi possível carregar as tarefas.</Vazio>}
        {!hook.isLoading && !hook.error && grupos[aba].length === 0 && <Vazio>{VAZIO[aba]}</Vazio>}
        <AnimatePresence initial mode="popLayout">
          {!hook.isLoading && grupos[aba].map((tarefa, i) => {
            const { titulo, apoio, link } = texto(tarefa);
            const prazo = rotuloPrazo(tarefa.due_date, hoje);
            // Só a primeira do foco, e só se já venceu ou vence hoje. Em dia, a lista fica neutra.
            const destaque = aba === "foco" && i === 0 && prazo.tom !== "normal";
            const acao = `ini-botao ${destaque ? "ini-prata" : "ini-texto"} !hidden w-[92px] flex-none sm:!inline-flex`;
            return (
              <motion.div
                key={`${aba}-${tarefa.id}`}
                layout={parado ? false : "position"}
                initial={parado ? false : { opacity: 0, x: -14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={parado ? undefined : { opacity: 0, x: 24, transition: { duration: 0.22 } }}
                transition={{ duration: 0.45, delay: 0.05 + Math.min(i, 7) * 0.045, ease: SUAVE }}
                data-tom={prazo.tom}
                className={`ini-linha flex flex-none items-center gap-3 sm:gap-3.5 ${destaque ? "ini-destaque my-1.5 h-[76px] px-3 sm:h-[84px] sm:px-4" : "h-[60px] border-b sm:h-[62px]"}`}
                style={destaque ? undefined : { borderColor: "var(--ini-trilho)" }}
              >
                <button type="button" className="-m-3 grid flex-none place-items-center p-3" disabled={!hook.canExecuteTask(tarefa)} onClick={() => void concluir(tarefa.id)} aria-label={`Concluir: ${titulo}`}>
                  <span className="ini-caixa"><Check size={13} strokeWidth={3} /></span>
                </button>
                <button type="button" onClick={() => abrir(tarefa.id)} className="ini-titulo min-w-0 flex-1 rounded-md text-left">
                  <span className={`block truncate font-semibold leading-snug ${destaque ? "text-[14.5px] sm:text-[18px]" : "text-[14px]"}`} title={titulo}>{titulo}</span>
                  <span className="block truncate text-[12.5px]" style={{ color: "var(--ini-texto-2)" }}>{apoio}</span>
                </button>
                <span className="max-w-[66px] flex-none text-right text-[12px] font-semibold leading-tight sm:max-w-none sm:text-[12.5px]" style={{ color: COR[prazo.tom] }}>{prazo.texto}</span>
                {link
                  ? <Link href={link} className={acao}>{link.startsWith("/crm") ? "Ver leads" : "Resolver"}</Link>
                  : <button type="button" onClick={() => abrir(tarefa.id)} className={acao}>Abrir</button>}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>

      {aviso && alerta && (
        <div className="mt-3 flex items-center gap-3 rounded-2xl py-2.5 pl-4 pr-2.5" style={{ background: "var(--ini-suave)" }}>
          <span aria-hidden className="h-2 w-2 flex-none rounded-full" style={{ background: "var(--ini-atencao)", boxShadow: "0 0 10px var(--ini-atencao)" }} />
          <p className="min-w-0 flex-1 text-[13px] leading-snug sm:text-[13.5px]" title={aviso.detail}>
            <strong className="font-semibold">{alerta.titulo}</strong>{alerta.onde ? ` em ${alerta.onde}` : ""}
          </p>
          <Link href={disparar ? "/whatsapp?aba=disparos" : aviso.action_url!} className="ini-botao flex-none">{disparar ? "Criar disparo" : aviso.module === "crm" ? "Ver leads" : "Resolver"}</Link>
        </div>
      )}
    </Cartao>
  );
}
