// Lembretes do Ao Vivo pelo WhatsApp (AstraCalls). Roda a cada minuto pelo cron.
import { AstraCallsClient, astraCallsConfig } from "@/lib/whatsapp-nurture/astracalls";
import { rotuloSessao } from "./agenda";
import { aoVivoUrlPublica } from "./host";
import { normalizarLembretes, type AvDb } from "./server";

export type TipoLembrete = "confirmacao" | "dia" | "hora" | "inicio";
const ORDEM: TipoLembrete[] = ["confirmacao", "dia", "hora", "inicio"];

const MIN = 60_000;
const HORA = 60 * MIN;

export interface Pendente {
  inicioMs: number;
  fimMs: number;
  criadoMs: number;
  entrou: boolean;
  enviados: string[];
  ativos: Record<TipoLembrete, boolean>;
}

/** Quais lembretes estão no prazo para esta inscrição agora (pode ser mais de um). */
export function lembretesDevidos(p: Pendente, agoraMs: number): TipoLembrete[] {
  const devidos: TipoLembrete[] = [];
  const ja = (t: TipoLembrete) => p.enviados.includes(t);
  if (agoraMs >= p.fimMs) return devidos;
  if (p.ativos.confirmacao && !ja("confirmacao") && agoraMs - p.criadoMs < 2 * HORA) devidos.push("confirmacao");
  if (p.ativos.dia && !ja("dia") && agoraMs >= p.inicioMs - 24 * HORA && agoraMs < p.inicioMs - 3 * HORA && p.criadoMs <= p.inicioMs - 25 * HORA) devidos.push("dia");
  if (p.ativos.hora && !ja("hora") && agoraMs >= p.inicioMs - HORA && agoraMs < p.inicioMs - 3 * MIN) devidos.push("hora");
  if (p.ativos.inicio && !ja("inicio") && !p.entrou && agoraMs >= p.inicioMs && agoraMs < p.inicioMs + 15 * MIN) devidos.push("inicio");
  return devidos;
}

/** Entre os devidos, manda só o mais recente (cada um já leva o link). */
export function escolherLembrete(devidos: TipoLembrete[]): TipoLembrete | null {
  let escolhido: TipoLembrete | null = null;
  for (const t of ORDEM) if (devidos.includes(t)) escolhido = t;
  return escolhido;
}

export function textoLembrete(tipo: TipoLembrete, dados: { nome: string; titulo: string; quando: string; link: string }): string {
  const primeiro = dados.nome.trim().split(/\s+/)[0] || "Oi";
  switch (tipo) {
    case "confirmacao":
      return `Oi, ${primeiro}! Sua vaga em *${dados.titulo}* está confirmada.\n\nA transmissão é ${dados.quando}. Este é o seu link de acesso (é só seu):\n${dados.link}`;
    case "dia":
      return `Oi, ${primeiro}! Passando para lembrar: *${dados.titulo}* é ${dados.quando}.\n\nSeu link de acesso:\n${dados.link}`;
    case "hora":
      return `${primeiro}, falta pouco! *${dados.titulo}* começa ${dados.quando}.\n\nEntre pelo seu link:\n${dados.link}`;
    case "inicio":
      return `${primeiro}, *${dados.titulo}* já começou! Entre agora pelo seu link:\n${dados.link}`;
  }
}

export interface ResultadoLembretes {
  ativo: boolean;
  motivo?: string;
  enviados: number;
  falhas: number;
}

/** Mesmo ritmo da nutrição do site: o número já foi restringido por excesso (padrão 1 por minuto). */
function limitePorMinuto(): number {
  const n = Number(process.env.WHATSAPP_MAX_PER_MINUTE ?? 1);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
}

export async function enviarLembretesAoVivo(db: AvDb, agoraMs = Date.now(), limite = limitePorMinuto()): Promise<ResultadoLembretes> {
  const config = astraCallsConfig();
  if (!config) return { ativo: false, motivo: "WhatsApp (AstraCalls) não configurado", enviados: 0, falhas: 0 };

  const { data: eventos } = await db.from("aovivo_eventos").select("id, slug, titulo, lembretes").eq("publicado", true).eq("demonstracao", false);
  const ativos = (eventos ?? []).filter((e) => normalizarLembretes(e.lembretes).ativo);
  if (!ativos.length) return { ativo: true, enviados: 0, falhas: 0 };

  const { data: sessoes } = await db
    .from("aovivo_sessoes")
    .select("id, evento_id, inicio, fim")
    .in("evento_id", ativos.map((e) => e.id))
    .gt("fim", new Date(agoraMs).toISOString())
    .lt("inicio", new Date(agoraMs + 25 * HORA).toISOString());
  if (!sessoes?.length) return { ativo: true, enviados: 0, falhas: 0 };

  const { data: inscricoes } = await db
    .from("aovivo_inscricoes")
    .select("id, sessao_id, nome, whatsapp, token, created_at, entrou_em, lembretes_enviados")
    .in("sessao_id", sessoes.map((s) => s.id))
    .limit(5000);

  const client = new AstraCallsClient(config);
  const restrito = await client.restriction().then((r) => r.active).catch(() => false);
  if (restrito) return { ativo: true, motivo: "WhatsApp com restrição temporária", enviados: 0, falhas: 0 };

  let enviados = 0;
  let falhas = 0;

  // Monta a fila e manda primeiro o que tem hora marcada (início, 1 hora antes).
  const PRIORIDADE: Record<TipoLembrete, number> = { inicio: 0, hora: 1, confirmacao: 2, dia: 3 };
  const fila = (inscricoes ?? [])
    .map((ins) => {
      const sessao = sessoes.find((s) => s.id === ins.sessao_id);
      const evento = sessao && ativos.find((e) => e.id === sessao.evento_id);
      if (!sessao || !evento) return null;
      const enviadosAntes: string[] = Array.isArray(ins.lembretes_enviados) ? ins.lembretes_enviados : [];
      const devidos = lembretesDevidos(
        {
          inicioMs: Date.parse(sessao.inicio),
          fimMs: Date.parse(sessao.fim),
          criadoMs: Date.parse(ins.created_at),
          entrou: Boolean(ins.entrou_em),
          enviados: enviadosAntes,
          ativos: normalizarLembretes(evento.lembretes),
        },
        agoraMs,
      );
      const tipo = escolherLembrete(devidos);
      return tipo ? { ins, sessao, evento, enviadosAntes, devidos, tipo } : null;
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => PRIORIDADE[a.tipo] - PRIORIDADE[b.tipo]);

  for (const { ins, sessao, evento, enviadosAntes, devidos, tipo } of fila) {
    if (enviados + falhas >= limite) break;

    // Marca antes de enviar: se o envio falhar no meio, não repete a mensagem.
    const marcados = Array.from(new Set([...enviadosAntes, ...devidos]));
    const { data: travou } = await db
      .from("aovivo_inscricoes")
      .update({ lembretes_enviados: marcados })
      .eq("id", ins.id)
      .filter("lembretes_enviados", "eq", `{${enviadosAntes.join(",")}}`)
      .select("id")
      .maybeSingle();
    if (!travou) continue;

    try {
      const contato = await client.checkContact(ins.whatsapp);
      if (!contato.exists || !contato.jid) throw new Error("Número não está no WhatsApp");
      const texto = textoLembrete(tipo, {
        nome: ins.nome,
        titulo: evento.titulo,
        quando: rotuloSessao(sessao.inicio, agoraMs),
        link: `${aoVivoUrlPublica("s")}/${ins.token}`,
      });
      const id = await client.newMessageId();
      await client.sendText(contato.jid, texto, id);
      enviados += 1;
    } catch (e) {
      falhas += 1;
      console.error("[ao-vivo] lembrete não enviado", ins.id, e instanceof Error ? e.message : e);
    }
  }
  return { ativo: true, enviados, falhas };
}
