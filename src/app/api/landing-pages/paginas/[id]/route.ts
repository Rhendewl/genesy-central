import { NextRequest, NextResponse } from "next/server";
import { encryptToken } from "@/lib/crypto";
import { validateWebhookUrl } from "@/lib/forms/webhook-delivery";
import { verifyPixelAccess } from "@/lib/site-meta-pixel";
import { LP_SLUGS_RESERVADOS } from "@/lib/lp/host";
import { prepararImagens } from "@/lib/lp/imagem-servidor";
import { LEAD_COLUNAS, PAGINA_COLUNAS, erro, limparCachePublico, linhaParaLead, linhaParaPagina, novoSegredo, paginaDoDono, paginaParaPainel, requireLpAdmin } from "@/lib/lp/server";
import { ehModelo, faltaParaPublicar, normalizarConteudo, slugTexto, type LpConteudo } from "@/lib/lp/types";

export const dynamic = "force-dynamic";

type Params = { params: { id: string } };

/** Página completa: leads recentes, visitas por dia, pastas e etapas do CRM. */
export async function GET(_req: NextRequest, { params }: Params) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const pagina = await paginaDoDono(db, ownerId, params.id);
  if (!pagina) return erro("Página não encontrada", 404);
  const [{ data: leads }, { count: totalLeads }, { data: visitas }, { data: pastas }, { data: pipelines }] = await Promise.all([
    db.from("lp_leads").select(LEAD_COLUNAS).eq("pagina_id", pagina.id).order("created_at", { ascending: false }).limit(500),
    db.from("lp_leads").select("id", { count: "exact", head: true }).eq("pagina_id", pagina.id),
    db.from("lp_visitas_dia").select("dia, visitas").eq("pagina_id", pagina.id).order("dia", { ascending: false }).limit(400),
    db.from("lp_pastas").select("id, nome").eq("owner_id", ownerId).order("nome"),
    db.from("crm_pipelines").select("id,name,is_active,crm_stages(id,name,order_index,is_active)").eq("user_id", ownerId).eq("is_active", true).order("created_at"),
  ]);
  return NextResponse.json({
    pagina: paginaParaPainel(pagina),
    leads: (leads ?? []).map(linhaParaLead),
    total_leads: totalLeads ?? 0,
    total_visitas: (visitas ?? []).reduce((s, v) => s + (Number(v.visitas) || 0), 0),
    pastas: (pastas ?? []).map((p) => ({ id: String(p.id), nome: String(p.nome ?? "") })),
    pipelines: pipelines ?? [],
    capi_disponivel: Boolean(process.env.TOKEN_ENCRYPTION_KEY),
  });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const pagina = await paginaDoDono(db, ownerId, params.id);
  if (!pagina) return erro("Página não encontrada", 404);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Dados inválidos", 400);
  const campos: Record<string, unknown> = {};

  if ("nome" in body) {
    const nome = String(body.nome ?? "").trim().slice(0, 120);
    if (!nome) return erro("Dê um nome à página", 400);
    campos.nome = nome;
  }
  const modelo = "modelo" in body && ehModelo(body.modelo) ? body.modelo : pagina.modelo;
  if (modelo !== pagina.modelo) campos.modelo = modelo;
  if ("conteudo" in body) campos.conteudo = normalizarConteudo(body.conteudo, modelo);
  if ("publicado" in body) campos.publicado = body.publicado === true;
  if (campos.publicado ?? pagina.publicado) {
    const falta = "conteudo" in campos || campos.publicado ? faltaParaPublicar((campos.conteudo as LpConteudo | undefined) ?? pagina.conteudo) : null;
    if (falta) return erro(falta, 400);
  }

  if ("slug" in body) {
    const slug = slugTexto(String(body.slug ?? ""));
    if (slug.length < 3) return erro("O endereço precisa de pelo menos 3 letras ou números", 400);
    if (LP_SLUGS_RESERVADOS.has(slug)) return erro("Esse endereço é reservado. Escolha outro.", 400);
    if (slug !== pagina.slug) {
      const { data: usado } = await db.from("lp_paginas").select("id").eq("slug", slug).maybeSingle();
      if (usado) return erro("Já existe uma página com esse endereço", 409);
      campos.slug = slug;
    }
  }

  if ("pasta_id" in body) {
    const { data: pasta } = await db.from("lp_pastas").select("id").eq("id", String(body.pasta_id ?? "")).eq("owner_id", ownerId).maybeSingle();
    if (!pasta) return erro("Pasta não encontrada", 400);
    campos.pasta_id = pasta.id;
  }

  if ("meta_pixel_id" in body) {
    const id = String(body.meta_pixel_id ?? "").replace(/\D/g, "").slice(0, 30);
    campos.meta_pixel_id = id || null;
    if (!id) campos.meta_capi_token_encrypted = null;
  }
  if ("meta_test_event_code" in body) campos.meta_test_event_code = String(body.meta_test_event_code ?? "").trim().slice(0, 40) || null;
  // Token da API de Conversões: texto novo grava (cifrado); string vazia apaga.
  if ("meta_capi_token" in body) {
    const token = String(body.meta_capi_token ?? "").trim();
    if (!token) campos.meta_capi_token_encrypted = null;
    else {
      const pixel = (campos.meta_pixel_id as string | null | undefined) ?? pagina.meta_pixel_id;
      if (!pixel) return erro("Informe o ID do pixel antes do token", 400);
      if (!process.env.TOKEN_ENCRYPTION_KEY) return erro("A chave de criptografia do servidor não está configurada", 500);
      const conferido = await verifyPixelAccess(pixel, token);
      if (!conferido.ok) return erro(`O Meta recusou o token: ${conferido.error}`, 400);
      campos.meta_capi_token_encrypted = encryptToken(token);
    }
  }

  if ("webhook_url" in body) {
    const url = String(body.webhook_url ?? "").trim().slice(0, 1000);
    if (!url) campos.webhook_url = null;
    else {
      try {
        await validateWebhookUrl(url);
      } catch (e) {
        return erro(e instanceof Error ? e.message : "Endereço do webhook inválido", 400);
      }
      campos.webhook_url = url;
      if (!pagina.webhook_segredo) campos.webhook_segredo = novoSegredo();
    }
  }

  if ("crm_stage_id" in body) {
    const stageId = typeof body.crm_stage_id === "string" && body.crm_stage_id ? body.crm_stage_id : null;
    if (stageId) {
      const { data: stage } = await db.from("crm_stages").select("id,pipeline_id,crm_pipelines!inner(user_id)").eq("id", stageId).eq("crm_pipelines.user_id", ownerId).maybeSingle();
      if (!stage) return erro("Etapa do CRM inválida", 400);
      campos.crm_stage_id = stage.id;
      campos.crm_pipeline_id = stage.pipeline_id;
    } else {
      campos.crm_stage_id = null;
      campos.crm_pipeline_id = null;
    }
  }

  if (!Object.keys(campos).length) return NextResponse.json({ pagina: paginaParaPainel(pagina) });
  const { data, error } = await db.from("lp_paginas").update(campos).eq("id", pagina.id).select(PAGINA_COLUNAS).single();
  if (error) return erro(error.message);
  const salva = linhaParaPagina(data);
  limparCachePublico(pagina.slug, salva.slug);
  // Ao salvar, as fotos já ficam prontas nos tamanhos da página, antes da primeira visita.
  prepararImagens(salva);
  return NextResponse.json({ pagina: paginaParaPainel(salva) });
}

/** Exclui a página com os leads e as visitas dela. */
export async function DELETE(_req: NextRequest, { params }: Params) {
  const auth = await requireLpAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const pagina = await paginaDoDono(db, ownerId, params.id);
  const { error } = await db.from("lp_paginas").delete().eq("id", params.id).eq("owner_id", ownerId);
  if (error) return erro(error.message);
  limparCachePublico(pagina?.slug);
  return NextResponse.json({ ok: true });
}
