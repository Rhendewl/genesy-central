import { NextRequest, NextResponse } from "next/server";
import { normalizarFicha, normalizarIaConfig, perguntasFeitas, type FalaDaConversa } from "@/lib/whatsapp-central/ia";
import { contextoDeReuniao } from "@/lib/whatsapp-central/agenda-server";
import { carregarConhecimento, gerarResposta, iaTemChave } from "@/lib/whatsapp-central/ia-server";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";
import { WA_IA_FICHA_VAZIA } from "@/lib/whatsapp-central/types";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Conversa de teste com a IA, usando a configuração que está na tela (mesmo sem
 * salvar). Não grava nada, não envia nada e não mexe no CRM.
 */
export async function POST(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  if (!iaTemChave()) return erro("O servidor está sem a chave da IA (ANTHROPIC_API_KEY)", 400);
  const body = (await req.json().catch(() => null)) as { config?: unknown; falas?: unknown; ficha?: unknown; nome?: unknown; nutricao?: unknown } | null;
  if (!body) return erro("Dados inválidos", 400);
  const config = normalizarIaConfig(body.config);
  const falas: FalaDaConversa[] = (Array.isArray(body.falas) ? body.falas : [])
    .slice(-40)
    .map((f) => ({ de: (f as { de?: string })?.de === "lead" ? ("lead" as const) : ("nos" as const), texto: String((f as { texto?: unknown })?.texto ?? "").slice(0, 1500) }))
    .filter((f) => f.texto.trim());
  if (!falas.length || falas[falas.length - 1].de !== "lead") return erro("Escreva a mensagem do lead", 400);
  try {
    const resposta = await gerarResposta(
      config,
      {
        lead: { nome: String(body.nome ?? "").slice(0, 80) || null, perfil: null, origem: "Teste", etapa: null },
        ficha: normalizarFicha(body.ficha, WA_IA_FICHA_VAZIA),
        estado: body.nutricao === true ? "nutricao" : "ativa",
        primeiraResposta: !falas.some((f) => f.de === "nos"),
        // No teste ela vê os horários de verdade, mas nada é marcado.
        reuniao: (await contextoDeReuniao(auth.db, auth.ownerId, null, new Date()).catch(() => null))?.contexto ?? null,
        perguntasFeitas: perguntasFeitas(falas),
      },
      falas,
      // O teste usa os documentos e as observações já salvos e ativos, como na conversa real.
      await carregarConhecimento(auth.db, auth.ownerId),
    );
    return NextResponse.json({ resposta });
  } catch (e) {
    // Rota só de administradores: o motivo aparece na tela para dar para corrigir.
    const motivo = (e instanceof Error ? e.message : "erro desconhecido").replace(/sk-[\w-]+/g, "[chave]").slice(0, 300);
    console.error("[whatsapp-central/ia] teste", motivo);
    return erro(`A IA não respondeu: ${motivo}`, 502);
  }
}
