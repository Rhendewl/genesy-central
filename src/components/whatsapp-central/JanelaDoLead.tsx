"use client";

// A mesma janela do cartão do lead no CRM, aberta de dentro do chat: mover de
// etapa, lembrete, etiquetas, notas e dados. Só é montada quando o botão é
// clicado, porque carrega os leads e os pipelines do CRM.
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import "@/components/crm/crm-mobile.css";
import { LeadModal } from "@/components/crm/LeadModal";
import { useLeads } from "@/hooks/useLeads";
import { usePipelines } from "@/hooks/usePipelines";
import { getSupabaseClient } from "@/lib/supabase";
import type { Lead } from "@/types";

export function JanelaDoLead({ leadId, onFechar }: { leadId: string; onFechar: () => void }) {
  const { getLeadById, createLead, updateLead, deleteLead, moveLead, transferLead } = useLeads();
  const { pipelines, isLoading: carregandoPipelines } = usePipelines();
  // O lead é buscado direto pelo id: a lista do CRM pode demorar ou vir incompleta.
  const [direto, setDireto] = useState<Lead | null | undefined>(undefined);
  useEffect(() => {
    let vivo = true;
    void getSupabaseClient().from("leads").select("*").eq("id", leadId).maybeSingle().then(({ data }) => {
      if (vivo) setDireto(data ? ({ ...(data as Lead), deal_value: (data as Lead).deal_value ?? 0 }) : null);
    });
    return () => { vivo = false; };
  }, [leadId]);
  const lead = getLeadById(leadId) ?? direto ?? null;
  const todasAsEtapas = useMemo(() => pipelines.flatMap((p) => p.crm_stages), [pipelines]);
  const etapas = useMemo(
    () => (pipelines.find((p) => p.id === lead?.pipeline_id)?.crm_stages ?? []).filter((e) => e.is_active).sort((a, b) => a.order_index - b.order_index),
    [pipelines, lead?.pipeline_id],
  );

  useEffect(() => {
    if (direto !== null || lead) return;
    toast.error("Este lead não foi encontrado no CRM");
    onFechar();
  }, [direto, lead, onFechar]);

  if (!lead || carregandoPipelines) return null;
  return (
    <LeadModal
      isOpen
      lead={lead}
      stages={etapas}
      pipelines={pipelines}
      onClose={onFechar}
      onCreate={createLead}
      onUpdate={updateLead}
      onDelete={deleteLead}
      onTransfer={transferLead}
      onMove={async (id, etapaId, nota) => {
        // A venda pede produto e valor, e essa janela só existe no quadro do CRM.
        if (todasAsEtapas.find((e) => e.id === etapaId)?.is_won && lead.stage_id !== etapaId) {
          return { ok: false, requireNote: false, error: "Para registrar a venda, abra o lead no CRM: lá a plataforma pede o produto e o valor." };
        }
        return moveLead(id, etapaId, nota);
      }}
    />
  );
}
