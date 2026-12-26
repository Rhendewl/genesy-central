import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { isAdministrativeMember } from "@/lib/user-access";
import { dispatchPushToUser } from "@/lib/notifications/push-dispatcher";
import { enviarParaAgente } from "@/lib/agentes/mensagens";
import { avisosDaHora, CONFIG_PADRAO, contarSemana, diaDe, EntradaInvalida, horaDaRodada, ligarPosts, type Aviso, type ConfigAvisos, type Pauta, type PostInstagram, type Rodada } from "./regras";

export type Banco = ReturnType<typeof createAdminSupabaseClientSemCache>;
export const erro = (mensagem: string, status: number) => NextResponse.json({ error: mensagem }, { status });

/** Cada pessoa vê só as próprias pautas; por enquanto, só administradores usam o módulo. */
export async function comAcesso(fn: (a: { db: Banco; dono: string; pessoa: string }) => Promise<NextResponse>): Promise<NextResponse> {
  try {
    const sessao = await createServerSupabaseClient();
    const { data: { user } } = await sessao.auth.getUser();
    if (!user) return erro("Não autenticado", 401);
    const { data: membro } = await sessao.from("user_profiles").select("owner_id, role, job_title").eq("auth_user_id", user.id).maybeSingle();
    if (!isAdministrativeMember(membro, membro ? membro.owner_id === user.id : true)) return erro("Acesso restrito a administradores", 403);
    return await fn({ db: createAdminSupabaseClientSemCache(), dono: (membro?.owner_id as string | undefined) ?? user.id, pessoa: user.id });
  } catch (e) {
    if (e instanceof EntradaInvalida) return erro(e.message, 400);
    console.error("[ritmo]", e);
    return erro("Não foi possível concluir. Tente de novo.", 500);
  }
}

export async function lerPautas(db: Banco, pessoa: string): Promise<Pauta[]> {
  const { data, error } = await db.from("ritmo_pautas").select("*").eq("user_id", pessoa).order("publicar_em", { ascending: true, nullsFirst: false }).order("created_at").limit(500);
  if (error) throw new Error(error.message);
  return (data ?? []) as Pauta[];
}

export async function lerConfig(db: Banco, pessoa: string): Promise<ConfigAvisos> {
  const { data, error } = await db.from("ritmo_avisos").select("ativo, hora, tom, relembrar, domingo, ideias, instagram").eq("user_id", pessoa).maybeSingle();
  if (error) throw new Error(error.message);
  // Sem linha gravada o cron não avisa ninguém: a tela precisa mostrar desligado.
  return (data as ConfigAvisos | null) ?? { ...CONFIG_PADRAO, ativo: false };
}

export async function contasDoInstagram(db: Banco, dono: string): Promise<string[]> {
  const { data } = await db.from("marketing_instagram_connections").select("username").eq("organization_id", dono).neq("status", "disconnected").order("username");
  return (data ?? []).map((c) => c.username as string);
}

/** Reels e carrosséis dos últimos 15 dias da conta escolhida (a sincronização da plataforma já os guarda). */
async function lerPosts(db: Banco, dono: string, conta: string | null): Promise<PostInstagram[]> {
  if (!conta) return [];
  const { data: conexao } = await db.from("marketing_instagram_connections").select("id").eq("organization_id", dono).eq("username", conta).maybeSingle();
  if (!conexao) return [];
  const { data, error } = await db.from("marketing_instagram_media").select("instagram_media_id, media_type, media_product_type, permalink, published_at")
    .eq("connection_id", conexao.id).gte("published_at", new Date(Date.now() - 15 * 86_400_000).toISOString()).order("published_at", { ascending: false }).limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).flatMap((m): PostInstagram[] => {
    const tipo = m.media_product_type === "REELS" ? "reel" : m.media_type === "CAROUSEL_ALBUM" ? "carrossel" : null;
    return tipo ? [{ id: m.instagram_media_id, tipo, publicado_em: m.published_at, permalink: m.permalink }] : [];
  });
}

/** Pautas com os posts do Instagram já ligados, e a contagem da semana. */
export async function situacao(db: Banco, dono: string, pessoa: string, agora = new Date()) {
  const [pautas, config] = await Promise.all([lerPautas(db, pessoa), lerConfig(db, pessoa)]);
  const posts = await lerPosts(db, dono, config.instagram);
  for (const { pauta, post } of ligarPosts(pautas, posts)) {
    const muda = { ig_media_id: post.id, ig_permalink: post.permalink, status: "publicada" as const, publicada_em: post.publicado_em, gravada_em: pauta.gravada_em ?? post.publicado_em };
    const { error } = await db.from("ritmo_pautas").update({ ...muda, updated_at: agora.toISOString() }).eq("id", pauta.id).eq("user_id", pessoa);
    if (!error) Object.assign(pauta, muda);
  }
  return { pautas, config, contagem: contarSemana(agora, pautas, posts) };
}

const COLUNAS_RODADA = "id, origem, tema, pedida_em, entregue_em, quantidade, resumo, descartes";
export async function ultimaRodada(db: Banco, pessoa: string): Promise<Rodada | null> {
  const { data, error } = await db.from("ritmo_rodadas").select(COLUNAS_RODADA).eq("user_id", pessoa).order("pedida_em", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Rodada | null;
}

/** Chama o Bruce pela mesma fila da conversa da plataforma. Devolve null se a rodada automática do dia já saiu. */
export async function pedirRodada(db: Banco, dono: string, pessoa: string, origem: "agenda" | "pedido", tema: string | null, agora = new Date()): Promise<Rodada | null> {
  const { data, error } = await db.from("ritmo_rodadas").insert({ owner_id: dono, user_id: pessoa, origem, tema, dia: diaDe(agora) }).select(COLUNAS_RODADA).single();
  if (error) { if (error.code === "23505") return null; throw new Error(error.message); }
  const rodada = data as Rodada;
  try {
    await enviarParaAgente(db, { ownerId: dono, agente: "bruce", origem: "plataforma", autorUserId: null, autorNome: "Ritmo", texto: [
      `[Ritmo] Rodada de pautas para o Instagram do Lancaster. rodada_id: ${rodada.id}`,
      tema ? `Ele pediu ideias sobre: ${tema}. Pelo menos 3 das pautas são desse tema.` : "",
      "Faça sem pedir aprovação: ele escolhe as pautas na plataforma.",
      "1. Chame a ferramenta ritmo_sinais (conector Genesy). Ela traz o guia, as dores do público, o que rendeu e o que não repetir. Siga o guia passo a passo.",
      "2. Pesquise as notícias na web e abra cada página que for usar.",
      "3. Escreva as 6 pautas, revise e mande por ritmo_criar_pautas com o rodada_id acima. Se o Revisor recusar alguma, corrija e mande de novo.",
      "Não mande as pautas no Telegram: a plataforma avisa. Só responda esta mensagem se não conseguir terminar, dizendo em uma frase o que faltou.",
    ].filter(Boolean).join("\n") });
  } catch (e) {
    await db.from("ritmo_rodadas").delete().eq("id", rodada.id);
    throw e;
  }
  return rodada;
}

/** Grava antes de enviar: se dois ciclos se cruzarem, só um manda. */
async function enviar(db: Banco, pessoa: string, aviso: Aviso, agora: Date): Promise<boolean> {
  const { error } = await db.from("ritmo_avisos_enviados").insert({ user_id: pessoa, chave: aviso.chave, dia: diaDe(agora), titulo: aviso.titulo });
  if (error) return false;
  const r = await dispatchPushToUser(db, pessoa, aviso.titulo, aviso.corpo, { url: aviso.url, tag: aviso.chave });
  await db.from("ritmo_avisos_enviados").update({ aceitos: r.accepted }).eq("user_id", pessoa).eq("chave", aviso.chave);
  return r.accepted > 0;
}

export async function rodarAvisos(db: Banco, agora = new Date()) {
  const { data: pessoas, error } = await db.from("ritmo_avisos").select("user_id, owner_id").eq("ativo", true);
  if (error) throw new Error(error.message);
  let enviados = 0, rodadas = 0;
  const falhas: string[] = [];
  for (const { user_id: pessoa, owner_id: dono } of pessoas ?? []) {
    try {
      const { pautas, config, contagem } = await situacao(db, dono, pessoa, agora);
      if (config.ideias && horaDaRodada(agora) && await pedirRodada(db, dono, pessoa, "agenda", null, agora)) rodadas++;
      const rodada = await ultimaRodada(db, pessoa);
      const { data: ja, error: e } = await db.from("ritmo_avisos_enviados").select("chave, dia").eq("user_id", pessoa).gte("dia", diaDe(new Date(agora.getTime() - 2 * 86_400_000)));
      if (e) throw new Error(e.message);
      const hoje = diaDe(agora);
      for (const aviso of avisosDaHora({ agora, config, pautas, contagem, rodada, enviados: new Set((ja ?? []).map((x) => x.chave as string)), enviadosHoje: (ja ?? []).filter((x) => x.dia === hoje).length })) {
        if (await enviar(db, pessoa, aviso, agora)) enviados++;
      }
    } catch (e) {
      console.error("[ritmo-avisos]", e);
      falhas.push(e instanceof Error ? e.message : "Falha desconhecida");
    }
  }
  return { pessoas: pessoas?.length ?? 0, enviados, rodadas, falhas };
}
