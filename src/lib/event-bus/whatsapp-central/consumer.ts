// Central do WhatsApp — liga os eventos do CRM às automações.
//
// O CRM só publica lead.stage.entered / lead.tag.added no
// EventBus; quem decide se alguma automação do WhatsApp começa é este consumer.

import type { SupabaseClient } from "@supabase/supabase-js";
import type { BusEvent, EventConsumer } from "@/lib/event-bus/types";
import { ConsumerPriority } from "@/lib/event-bus/types";
import type { LeadStageEnteredPayload, LeadTagChangedPayload } from "@/lib/event-bus/domain-events";
import { aoEventoDoLead } from "@/lib/whatsapp-central/engine";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;

export function createWhatsappCentralConsumer(db: Db): EventConsumer {
  return {
    name: "whatsapp-central.automacoes",
    priority: ConsumerPriority.NORMAL,
    events: ["lead.stage.entered", "lead.tag.added"],

    async handle(event: BusEvent): Promise<void> {
      try {
        if (event.type === "lead.stage.entered") {
          const p = event.payload as LeadStageEnteredPayload;
          if (!p?.leadId || !p?.stageId) return;
          // O CRM não publica lead.created: a chegada do lead é a entrada na
          // primeira etapa (fromStageId nulo).
          if (p.fromStageId == null) await aoEventoDoLead(db, "lead_novo", { leadId: p.leadId, stageId: p.stageId });
          await aoEventoDoLead(db, "entrou_etapa", { leadId: p.leadId, stageId: p.stageId });
        } else if (event.type === "lead.tag.added") {
          const p = event.payload as LeadTagChangedPayload;
          if (p?.leadId && p?.tagId) await aoEventoDoLead(db, "tag_adicionada", { leadId: p.leadId, tagId: p.tagId });
        }
      } catch (e) {
        // Uma falha aqui nunca pode atrapalhar o CRM.
        console.error("[whatsapp-central] gatilho falhou", e);
      }
    },
  };
}
