// Leitura da página pública (aovivo.genesycompany.com). Sem login: o acesso à
// sala é pelo token pessoal da inscrição.
import { unstable_noStore as semCache } from "next/cache";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { estadoAcesso } from "./agenda";
import { EVENTO_COLUNAS, linhaParaEvento, type AvDb } from "./server";
import type { AudienciaSimulada } from "./audiencia";
import type { AoVivoEvento, AoVivoSessao, EstadoAcesso } from "./types";

/** O que a página pública pode ver do evento (sem CRM nem dados internos). */
export interface EventoPublico {
  slug: string;
  titulo: string;
  descricao: string;
  apresentador_nome: string;
  video_url: string;
  video_duracao_seg: number;
  tema_padrao: "claro" | "escuro";
  selo: string;
  meta_pixel_id: string | null;
  banner_url: string | null;
  beneficios: string[];
  contador: { mostrar: boolean; minimo: number };
  /** Evento de demonstração (a sala mostra que é demonstração). */
  demonstracao: boolean;
  /** Configuração do contador simulado; só vem em evento de demonstração com a simulação ligada. */
  audiencia: AudienciaSimulada | null;
}

export function eventoPublico(e: AoVivoEvento): EventoPublico {
  return {
    slug: e.slug,
    titulo: e.titulo,
    descricao: e.descricao,
    apresentador_nome: e.apresentador_nome,
    video_url: e.video_url,
    video_duracao_seg: e.video_duracao_seg,
    tema_padrao: e.tema_padrao,
    selo: e.selo,
    // Evento de demonstração não dispara o pixel (não mistura com dados de anúncio).
    meta_pixel_id: e.demonstracao ? null : e.meta_pixel_id,
    banner_url: e.banner_url,
    beneficios: e.beneficios,
    contador: e.contador,
    demonstracao: e.demonstracao,
    audiencia: e.demonstracao && e.audiencia_simulada.ativo ? e.audiencia_simulada : null,
  };
}

export async function eventoPorSlug(db: AvDb, slug: string, exigirPublicado = true): Promise<(AoVivoEvento & { owner_id: string }) | null> {
  semCache();
  const { data } = await db.from("aovivo_eventos").select(`${EVENTO_COLUNAS}, owner_id`).eq("slug", slug).maybeSingle();
  if (!data) return null;
  if (exigirPublicado && data.publicado !== true) return null;
  return { ...linhaParaEvento(data), owner_id: String(data.owner_id) };
}

export interface Inscricao {
  id: string;
  evento_id: string;
  sessao_id: string;
  nome: string;
  whatsapp: string;
  entrou_em: string | null;
  ultimo_ping: string | null;
  assistiu_ate_seg: number;
  crm_lead_id: string | null;
}

export interface ContextoSala {
  db: AvDb;
  inscricao: Inscricao;
  sessao: AoVivoSessao;
  evento: AoVivoEvento & { owner_id: string };
  estado: EstadoAcesso;
  agoraMs: number;
}

export async function carregarPorToken(token: string): Promise<ContextoSala | null> {
  semCache();
  if (!token || token.length < 16 || token.length > 64) return null;
  const db = createAdminSupabaseClientSemCache();
  const { data: ins } = await db
    .from("aovivo_inscricoes")
    .select("id, evento_id, sessao_id, nome, whatsapp, entrou_em, ultimo_ping, assistiu_ate_seg, crm_lead_id")
    .eq("token", token)
    .maybeSingle();
  if (!ins) return null;
  const [{ data: sessao }, { data: ev }] = await Promise.all([
    db.from("aovivo_sessoes").select("id, evento_id, inicio, fim").eq("id", ins.sessao_id).maybeSingle(),
    db.from("aovivo_eventos").select(`${EVENTO_COLUNAS}, owner_id`).eq("id", ins.evento_id).maybeSingle(),
  ]);
  if (!sessao || !ev) return null;
  const evento = { ...linhaParaEvento(ev), owner_id: String(ev.owner_id) };
  const agoraMs = Date.now();
  const estado = estadoAcesso({ inicioMs: Date.parse(sessao.inicio), fimMs: Date.parse(sessao.fim), agoraMs });
  return { db, inscricao: ins as Inscricao, sessao: sessao as AoVivoSessao, evento, estado, agoraMs };
}

/** "Mariana Souza" → "Mariana S." */
export function nomeCurto(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "Participante";
  const primeiro = partes[0].slice(0, 24);
  return partes.length > 1 ? `${primeiro} ${partes[partes.length - 1][0].toUpperCase()}.` : primeiro;
}
