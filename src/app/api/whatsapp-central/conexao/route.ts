import { NextRequest, NextResponse } from "next/server";
import { encryptToken } from "@/lib/crypto";
import { MetaErro, assinarWebhooks, lerNumero, pinValido, registrarNumero } from "@/lib/whatsapp-central/meta";
import { carregarConexao, carregarConfig, erro, requireWaAdmin, type WaDb } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

const WEBHOOK = "https://dash.genesycompany.com/api/whatsapp-central/webhook";

function ambiente() {
  return {
    webhook_url: WEBHOOK,
    tem_segredo_do_app: Boolean(process.env.WHATSAPP_APP_SECRET ?? process.env.META_APP_SECRET),
    tem_token_de_verificacao: Boolean(process.env.WHATSAPP_VERIFY_TOKEN ?? process.env.META_VERIFY_TOKEN),
    tem_chave_de_cifra: Boolean(process.env.TOKEN_ENCRYPTION_KEY),
    tem_id_do_app: Boolean(process.env.WHATSAPP_APP_ID ?? process.env.META_APP_ID),
  };
}

export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  return NextResponse.json({ config: await carregarConfig(auth.db, auth.ownerId), ambiente: ambiente() });
}

/** O que estava na fila não pode mudar de mundo: simulado não vira envio real, e vice-versa. */
async function limparFila(db: WaDb, ownerId: string, motivo: string) {
  const { data: canceladas } = await db.from("wa_mensagens").update({ status: "cancelada", motivo }).eq("owner_id", ownerId).in("status", ["fila", "aguardando_aprovacao"]).select("id");
  const { data: pausadas } = await db.from("wa_automacoes").update({ status: "pausada" }).eq("owner_id", ownerId).eq("status", "ativa").select("id");
  await db.from("wa_execucoes").update({ status: "parada" }).eq("owner_id", ownerId).eq("status", "ativa");
  await db.from("wa_disparos").update({ status: "cancelado", concluido_em: new Date().toISOString() }).eq("owner_id", ownerId).in("status", ["agendado", "enviando"]);
  return { canceladas: canceladas?.length ?? 0, pausadas: pausadas?.length ?? 0 };
}

/** Salva e testa a conexão: lê o número na Meta e liga o app à conta para receber webhooks. */
export async function POST(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { waba_id?: unknown; phone_number_id?: unknown; token?: unknown; pin?: unknown } | null;
  const wabaId = String(body?.waba_id ?? "").replace(/\D/g, "");
  const phoneNumberId = String(body?.phone_number_id ?? "").replace(/\D/g, "");
  const tokenNovo = typeof body?.token === "string" ? body.token.trim() : "";
  const pin = String(body?.pin ?? "").trim();
  if (!wabaId || !phoneNumberId) return erro("Informe a identificação da conta do WhatsApp e a do número", 400);
  if (pin && !pinValido(pin)) return erro("O PIN precisa ter exatamente 6 números", 400);
  if (!process.env.TOKEN_ENCRYPTION_KEY) return erro("Falta a variável TOKEN_ENCRYPTION_KEY no servidor para guardar o token com segurança", 503);

  const atual = await carregarConexao(db, ownerId);
  const token = tokenNovo || atual.conexao?.token || "";
  if (!token) return erro("Cole o token de acesso do usuário do sistema", 400);
  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN ?? process.env.META_VERIFY_TOKEN;
  if (!verifyToken) return erro("Falta a variável WHATSAPP_VERIFY_TOKEN no servidor: sem ela a Meta não confirma o endereço que recebe as respostas dos leads", 503);
  const conexao = { wabaId, phoneNumberId, token };
  // Em qual chamada a Meta recusou: sem isso o erro dela não diz se o problema é o número, o registro ou a conta.
  let etapa = "ao ler o número (confira a identificação do número e as permissões do token)";
  try {
    let info = await lerNumero(conexao);
    // Número novo: precisa ser registrado na API antes de enviar qualquer coisa.
    if (!info.registrado && !pin) return NextResponse.json({ error: "Este número ainda não está registrado na API. Escolha um PIN de 6 números no campo abaixo e conecte de novo.", precisa_pin: true }, { status: 400 });
    if (pin) {
      etapa = "ao registrar o número na API com o PIN";
      await registrarNumero(conexao, pin);
      etapa = "ao ler o número depois do registro";
      info = await lerNumero(conexao);
    }
    // A Meta chama o nosso endereço na hora para conferir o token de verificação.
    etapa = "ao ligar o app à conta do WhatsApp para receber as respostas (confira a identificação da conta: precisa ser a da conta de mensagens da API, e o token precisa ter acesso a ela)";
    await assinarWebhooks(conexao, { url: WEBHOOK, verifyToken });
    etapa = "ao salvar";
    const { error } = await db.from("wa_config").upsert(
      {
        owner_id: ownerId,
        waba_id: wabaId,
        phone_number_id: phoneNumberId,
        ...(tokenNovo ? { token_encrypted: encryptToken(tokenNovo) } : {}),
        provedor: "meta",
        numero: info.numero,
        nome_verificado: info.nome_verificado,
        qualidade: info.qualidade,
        conectado_em: new Date().toISOString(),
        conexao_erro: null,
      },
      { onConflict: "owner_id" },
    );
    if (error) return erro(error.code === "23505" ? "Este número já está conectado em outra conta da plataforma" : error.message, 400);
    return NextResponse.json({ config: await carregarConfig(db, ownerId), ambiente: ambiente() });
  } catch (e) {
    const mensagem = e instanceof MetaErro ? e.message : e instanceof Error ? e.message : "Não foi possível falar com a Meta";
    return erro(`A Meta não aceitou a conexão ${etapa}: ${mensagem}`, 400);
  }
}

/** Liga o envio real ou volta para a simulação. Nos dois sentidos a fila é zerada e as automações pausam. */
export async function PATCH(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const body = (await req.json().catch(() => null)) as { acao?: string } | null;
  const { config, conexao } = await carregarConexao(db, ownerId);

  if (body?.acao === "ativar") {
    if (config.modo === "ativo") return erro("O envio real já está ligado", 400);
    if (!conexao) return erro("Conecte e teste a conta antes de ligar o envio real", 400);
    const amb = ambiente();
    if (!amb.tem_segredo_do_app || !amb.tem_token_de_verificacao) return erro("Faltam variáveis do webhook no servidor (segredo do app e token de verificação)", 400);
    try {
      await lerNumero(conexao);
    } catch (e) {
      return erro(`A conexão com a Meta falhou: ${e instanceof Error ? e.message : "erro"}`, 400);
    }
    const limpeza = await limparFila(db, ownerId, "Fila da simulação encerrada ao ligar o envio real");
    // Aprovações da simulação não valem na Meta: os modelos voltam a rascunho para serem enviados de verdade.
    const { data: modelos } = await db.from("wa_modelos").update({ status: "rascunho", motivo_recusa: null }).eq("owner_id", ownerId).eq("resposta_rapida", false).is("provedor_id", null).neq("status", "rascunho").select("id");
    const { error } = await db.from("wa_config").update({ modo: "ativo" }).eq("owner_id", ownerId);
    if (error) return erro(error.message);
    return NextResponse.json({ config: await carregarConfig(db, ownerId), ambiente: ambiente(), limpeza: { ...limpeza, modelos: modelos?.length ?? 0 } });
  }

  if (body?.acao === "simulacao") {
    if (config.modo === "simulacao") return erro("A conta já está em simulação", 400);
    const limpeza = await limparFila(db, ownerId, "Envio real desligado");
    const { error } = await db.from("wa_config").update({ modo: "simulacao" }).eq("owner_id", ownerId);
    if (error) return erro(error.message);
    return NextResponse.json({ config: await carregarConfig(db, ownerId), ambiente: ambiente(), limpeza: { ...limpeza, modelos: 0 } });
  }
  return erro("Ação desconhecida", 400);
}
