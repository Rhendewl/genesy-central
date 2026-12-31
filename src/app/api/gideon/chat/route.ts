import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { exigirAdminGideon } from "@/lib/gideon/acesso";
import { createAdminSupabaseClient, createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { lerObra } from "@/lib/gideon/leitura/obra";
import { todayInFortaleza } from "@/lib/crm/sale";
import { FERRAMENTAS_CHAT, ferramentaPorNome } from "@/lib/gideon/chat/ferramentas";
import { promptGideon } from "@/lib/gideon/chat/prompt";
import { gastoDoMes, registrarUso, tetoMensalUsd } from "@/lib/gideon/chat/uso";
import { linkDaAcao, registrarAcao } from "@/lib/gideon/chat/acoes";
import { mensagemDeErro } from "@/lib/gideon/chat/erros";
import { chaveLeitura, historicoCurto, lerContextoLeitura, modoGideon, perguntaDaLeitura } from "@/lib/gideon/agente/ponte";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

const MAX_VOLTAS = 6;
const MAX_HISTORICO = 20;

type Turno = { role: "user" | "assistant"; content: string };

export interface PropostaChat { id: string; tool: string; args: Record<string, unknown>; resumo: string }
export interface AcaoChat { tool: string; resumo: string; url: string | null; ok: boolean; erro?: string }

function lerHistorico(body: unknown): Turno[] {
  const mensagens = (body as { mensagens?: unknown })?.mensagens;
  if (!Array.isArray(mensagens)) return [];
  const turnos = mensagens
    .filter((m): m is Turno => !!m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim() !== "")
    .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }))
    .slice(-MAX_HISTORICO);
  while (turnos.length && turnos[0].role !== "user") turnos.shift();
  return turnos;
}

function dataLonga(iso: string) {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

// POST /api/gideon/chat  { mensagens: [{ role, content }] }
//   modo agente (padrão) → { pedido_id }: a sessão "gideon" no servidor responde; o chat acompanha em /api/gideon/pedidos/:id
//   modo api             → { texto, propostas, acoes }: responde na hora com a chave da Anthropic
export async function POST(req: NextRequest) {
  const acesso = await exigirAdminGideon();
  if (!acesso.ok) return NextResponse.json({ error: acesso.error }, { status: acesso.status });

  const corpo = await req.json().catch(() => null) as { leitura?: unknown; atualizar?: unknown } | null;
  const leitura = lerContextoLeitura(corpo?.leitura);
  const historico = lerHistorico(corpo);
  // "Ler dados" de uma tela vira a última pergunta da conversa.
  if (leitura) historico.push({ role: "user", content: perguntaDaLeitura(leitura) });
  if (historico.length === 0 || historico[historico.length - 1].role !== "user") {
    return NextResponse.json({ error: "Envie uma mensagem." }, { status: 400 });
  }

  const db = createAdminSupabaseClient();

  if (modoGideon() === "agente") {
    const { data: vivo } = await db.from("gideon_agente_status").select("visto_em").eq("owner_id", acesso.ownerId).maybeSingle();
    if (!vivo || Date.now() - new Date(vivo.visto_em as string).getTime() > 3 * 60_000) {
      return NextResponse.json({ error: "A sessão do Gideon não está ligada no servidor dos agentes. Peça ao Alfred para religar (tmux gideon) e tente de novo." }, { status: 503 });
    }
    // A leitura de uma tela fica guardada no dia: reabrir é instantâneo e não gasta o agente de novo.
    const hojeFtz = todayInFortaleza();
    const chave = leitura ? chaveLeitura(leitura, hojeFtz, acesso.authUserId) : null;
    if (chave && corpo?.atualizar !== true) {
      const { data: guardada } = await db.from("gideon_pedidos").select("id")
        .eq("owner_id", acesso.ownerId).eq("chave_cache", chave).eq("status", "respondido")
        .order("respondido_at", { ascending: false }).limit(1).maybeSingle();
      if (guardada) {
        // Copia para quem está pedindo agora (o pedido é lido só por quem pediu).
        const { data: original } = await db.from("gideon_pedidos").select("resposta,respondido_at").eq("id", guardada.id).single();
        const { data: copia } = await db.from("gideon_pedidos").insert({
          owner_id: acesso.ownerId, user_id: acesso.authUserId, tipo: "leitura", contexto: leitura,
          pergunta: perguntaDaLeitura(leitura!), status: "respondido", resposta: original?.resposta, respondido_at: original?.respondido_at,
        }).select("id").single();
        if (copia) return NextResponse.json({ pedido_id: copia.id, guardada: true });
      }
    }
    // Obra Digital: o pacote vai junto com o pedido (é da pessoa que pediu, e a sessão não precisa buscar).
    let contexto: Record<string, unknown> | null = leitura;
    if (leitura?.tela === "obra") {
      try {
        contexto = { ...leitura, pacote: await lerObra(createAdminSupabaseClientSemCache(), acesso.ownerId, acesso.authUserId, leitura.dias) };
      } catch (e) {
        console.error("[gideon/chat] obra", e);
        return NextResponse.json({ error: "Não consegui ler os números da Obra Digital agora. Tente de novo." }, { status: 500 });
      }
    }
    const { data: perfilAg } = await db.from("user_profiles").select("full_name").eq("auth_user_id", acesso.authUserId).limit(1).maybeSingle();
    const { data: pedido, error } = await db.from("gideon_pedidos").insert({
      owner_id: acesso.ownerId,
      user_id: acesso.authUserId,
      nome: ((perfilAg?.full_name as string | undefined) ?? "").split(" ")[0] || null,
      tipo: leitura ? "leitura" : "chat",
      contexto,
      chave_cache: chave,
      historico: leitura ? [] : historicoCurto(historico.slice(0, -1)),
      pergunta: historico[historico.length - 1].content,
    }).select("id").single();
    if (error || !pedido) return NextResponse.json({ error: "Não consegui enviar a mensagem ao Gideon." }, { status: 500 });
    return NextResponse.json({ pedido_id: pedido.id });
  }

  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: "A chave da IA não está configurada no servidor." }, { status: 503 });
  const gasto = await gastoDoMes(db, acesso.ownerId);
  if (gasto >= tetoMensalUsd()) {
    return NextResponse.json({
      texto: `Cheguei ao teto de uso de IA deste mês (US$ ${tetoMensalUsd().toFixed(0)}). Os alertas e as tarefas automáticas continuam funcionando. O chat volta no dia 1º.`,
      propostas: [], acoes: [],
    });
  }

  const { data: perfil } = await db.from("user_profiles").select("full_name").eq("auth_user_id", acesso.authUserId).limit(1).maybeSingle();
  const nome = ((perfil?.full_name as string | undefined) ?? "").split(" ")[0] || "você";

  const ai = new Anthropic({ timeout: 60_000, maxRetries: 1 });
  const model = process.env.GIDEON_MODEL || "claude-sonnet-5-5";
  const tools = FERRAMENTAS_CHAT.map(f => ({ name: f.name, description: f.description, input_schema: f.input_schema as Anthropic.Tool.InputSchema }));
  const system: Anthropic.TextBlockParam[] = [{ type: "text", text: promptGideon({ nome, hoje: dataLonga(todayInFortaleza()) }), cache_control: { type: "ephemeral" } }];
  const messages: Anthropic.MessageParam[] = historico.map(t => ({ role: t.role, content: t.content }));
  const propostas: PropostaChat[] = [];
  const acoes: AcaoChat[] = [];
  const ctx = { ownerId: acesso.ownerId };

  try {
    for (let volta = 0; volta < MAX_VOLTAS; volta++) {
      const res = await ai.messages.create({ model, max_tokens: 1500, system, tools, messages });
      await registrarUso(db, acesso.ownerId, res.usage);

      if (res.stop_reason !== "tool_use") {
        const texto = res.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map(b => b.text).join("\n").trim();
        return NextResponse.json({ texto: texto || "Pronto.", propostas, acoes });
      }

      messages.push({ role: "assistant", content: res.content });
      const resultados: Anthropic.ToolResultBlockParam[] = [];
      for (const bloco of res.content) {
        if (bloco.type !== "tool_use") continue;
        const f = ferramentaPorNome(bloco.name);
        const args = (bloco.input ?? {}) as Record<string, unknown>;
        if (!f) {
          resultados.push({ type: "tool_result", tool_use_id: bloco.id, content: "Ferramenta inexistente.", is_error: true });
          continue;
        }
        if (f.tipo === "confirmar") {
          const resumo = f.resumo ? f.resumo(args) : f.name;
          propostas.push({ id: randomUUID(), tool: f.name, args, resumo });
          resultados.push({ type: "tool_result", tool_use_id: bloco.id, content: `Cartão de confirmação mostrado: "${resumo}". Ainda NÃO foi lançado. Diga em uma frase que é só confirmar no cartão.` });
          continue;
        }
        try {
          const saida = await f.run(args, ctx);
          if (f.tipo === "direta") {
            const resumo = f.resumo ? f.resumo(args) : f.name;
            await registrarAcao(db, { ownerId: acesso.ownerId, actorUserId: acesso.authUserId, tool: f.name, args, resumo, status: "feita", resultado: saida });
            acoes.push({ tool: f.name, resumo, url: linkDaAcao(f.name, saida), ok: true });
          }
          resultados.push({ type: "tool_result", tool_use_id: bloco.id, content: JSON.stringify(saida).slice(0, 30_000) });
        } catch (error) {
          const msg = error instanceof Error ? error.message : "Falha na ferramenta";
          if (f.tipo === "direta") {
            const resumo = f.resumo ? f.resumo(args) : f.name;
            await registrarAcao(db, { ownerId: acesso.ownerId, actorUserId: acesso.authUserId, tool: f.name, args, resumo, status: "erro", erro: msg });
            acoes.push({ tool: f.name, resumo, url: null, ok: false, erro: msg });
          }
          resultados.push({ type: "tool_result", tool_use_id: bloco.id, content: msg, is_error: true });
        }
      }
      messages.push({ role: "user", content: resultados });
    }
    return NextResponse.json({ texto: "Não consegui fechar a análise agora. Tente uma pergunta mais específica, como um pipeline ou uma conta.", propostas, acoes });
  } catch (error) {
    console.error("[gideon/chat]", error);
    return NextResponse.json({ error: mensagemDeErro(error) }, { status: 502 });
  }
}
