// ─────────────────────────────────────────────────────────────────────────────
// Leitura da Obra Digital (conteúdo do Instagram): o que os posts renderam, a
// meta da semana, a fila de pautas e os contatos que vieram do Instagram.
// calcularLeituraObra é pura; lerObra busca no banco e chama ela.
// ─────────────────────────────────────────────────────────────────────────────

import { lerPosts, mediana, notas, type Formato, type PostLido } from "@/lib/ritmo/leitura";
import { diaDe, horaDe, META_POSTS, postsDa, semanaDe, TIPOS, TIPOS_META, type Contagem, type Pauta } from "@/lib/ritmo/regras";
import { contarReserva, postsLidos, situacao, type Banco } from "@/lib/ritmo/servidor";
import { FORMATO_RESPOSTA, numero, ordenarSinais, r1, r2, type PacoteLeitura, type SinalLeitura } from "./tipos";

const DIA = 86_400_000;
/** Post novo ainda está ganhando alcance: fica fora das medianas até completar 2 dias. */
const MATURA = 2 * DIA;
/** Com menos posts que isso num período, a comparação é palpite. */
const MINIMO = 4;
export const DIAS_OBRA = 28;

export interface LeadObra { created_at: string; is_won: boolean | null }
export interface EntradaObra {
  dias: number;
  agora: Date;
  conectado: boolean;
  /** posts dos últimos 168 dias */
  posts: PostLido[];
  leads: LeadObra[];
  pautas: Pauta[];
  contagem: Contagem;
  reserva: number;
}

const NOME: Record<Formato, string> = { reel: "reel", carrossel: "carrossel", foto: "post estático" };
const PLURAL: Record<Formato, string> = { reel: "reels", carrossel: "carrosséis", foto: "posts estáticos" };
const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");
const n = (q: number, um: string, varios: string) => `${q} ${q === 1 ? um : varios}`;
const med = (l: PostLido[], k: (p: PostLido) => number) => (l.length ? mediana(l.map(k)) : null);
const interacoes = (p: PostLido) => p.curtidas + p.comentarios + p.salvos + p.envios;
const curta = (t: string | null, max = 90) => (t ?? "").replace(/\s+/g, " ").trim().slice(0, max) || "(sem legenda)";

/** Interações ÷ alcance do conjunto, em %. */
function taxa(l: PostLido[]): number | null {
  const alcance = l.reduce((s, p) => s + p.alcance, 0);
  return alcance > 0 ? (l.reduce((s, p) => s + interacoes(p), 0) / alcance) * 100 : null;
}

/** Hora de postar 10 minutos antes do pico, nunca no horário redondo (pedido do dono). */
const antesDoPico = (hora: number) => `${String(hora - 1).padStart(2, "0")}:50`;

const COMO_DECIDIR = [
  FORMATO_RESPOSTA,
  "Se houver sinal positivo, ponha antes de 'O que fazer' o bloco 'O que está indo bem', com 1 ou 2 pontos.",
  "Nesta leitura a pergunta por trás é sempre: o que gravar, quando postar e o que mudar. Cada ação precisa sair de um número do pacote e dizer qual pauta ou qual post (pelo título), não 'poste mais'.",
  "Comece pelo que destrava a semana (recortes.semana); depois o que muda o resultado das próximas.",
  "A meta é de 3 posts por semana em qualquer formato: não cobre quantidade por formato.",
  "Os números são do perfil, não de tráfego pago. São poucos posts: trate diferença pequena ou recorte com 3 posts ou menos como teste, e diga isso. Não afirme causa que os dados não mostram.",
  "Quando uma ação estiver em acoes_possiveis, mande-a também em 'propostas' (no máximo 3) e diga em uma frase que é só confirmar no cartão. Nunca diga que já fez.",
  "Pauta nova é com o agente das pautas (obra_pedir_pauta), nunca com o Bruce.",
].join(" ");

/** O que o Gideon pode propor. Vai no pacote para a sessão saber montar as propostas. */
export const ACOES_OBRA = [
  { tool: "obra_marcar_pauta", quando: "Pôr uma pauta do canteiro na fila ou marcar/mudar o dia e a hora de uma pauta da fila.", args: { pauta_id: "id que está em recortes", quando: "AAAA-MM-DDTHH:MM, hora de Fortaleza, no futuro", titulo: "título da pauta (aparece no cartão)" } },
  { tool: "obra_mudar_horario", quando: "Mudar a hora de todas as pautas da fila que já têm dia marcado e ainda não foram agendadas no Instagram.", args: { hora: "HH:MM, 10 minutos antes do pico (ex.: 18:50)" } },
  { tool: "obra_pedir_pauta", quando: "Deixar um pedido para a próxima rodada de ideias (segunda, 6h45).", args: { texto: "o pedido em uma ou duas frases, até 300 caracteres", post_id: "opcional: id do post que serve de modelo" } },
  { tool: "obra_adiantar_entrega", quando: "Soltar agora as ideias de reserva. Só se recortes.semana.ideias_de_reserva for maior que 0.", args: {} },
];

export function calcularLeituraObra(e: EntradaObra): PacoteLeitura {
  const t = e.agora.getTime();
  const de = new Date(t - e.dias * DIA), deAnt = new Date(t - 2 * e.dias * DIA);
  const quando = (p: PostLido) => new Date(p.t).getTime();
  const atual = e.posts.filter(p => quando(p) >= de.getTime() && quando(p) <= t);
  const anterior = e.posts.filter(p => quando(p) >= deAnt.getTime() && quando(p) < de.getTime());
  const maduros = atual.filter(p => t - quando(p) >= MATURA);
  const novos = atual.filter(p => t - quando(p) < MATURA);
  const comparavel = maduros.length >= MINIMO && anterior.length >= MINIMO;

  const leads = e.leads.filter(l => l.created_at >= de.toISOString());
  const leadsAnt = e.leads.filter(l => l.created_at >= deAnt.toISOString() && l.created_at < de.toISOString());
  const reels = (l: PostLido[]) => l.filter(p => p.tipo === "reel" && p.assistido > 0);
  const arred = (v: number | null) => (v == null ? null : r1(v));

  const alcance = med(maduros, p => p.alcance), alcanceAnt = med(anterior, p => p.alcance);
  const tx = taxa(maduros), txAnt = taxa(anterior);

  const sinais: SinalLeitura[] = [];

  // ── A semana ──────────────────────────────────────────────────────────────
  const { inicio, fim } = semanaDe(e.agora);
  const noAr = postsDa(e.contagem), faltam = Math.max(0, META_POSTS - noAr);
  const vivas = e.pautas.filter(p => TIPOS_META.includes(p.tipo));
  const naFila = vivas.filter(p => p.status === "pronta" || p.status === "gravada");
  const ms = (p: Pauta) => (p.publicar_em ? new Date(p.publicar_em).getTime() : null);
  const atrasadas = naFila.filter(p => !p.programada && ms(p) !== null && ms(p)! < t);
  const daSemana = naFila.filter(p => ms(p) !== null && ms(p)! >= t && ms(p)! < fim.getTime());
  const daProxima = naFila.filter(p => ms(p) !== null && ms(p)! >= fim.getTime() && ms(p)! < fim.getTime() + 7 * DIA);
  const canteiro = vivas.filter(p => p.status === "sugerida");
  const diasRestantes = Math.max(1, Math.ceil((fim.getTime() - t) / DIA));

  if (faltam > 0) {
    const descoberto = faltam - daSemana.length;
    const prazo = diasRestantes === 1 ? "hoje é o último dia" : `restam ${diasRestantes} dias, contando hoje`;
    if (descoberto > 0) sinais.push({ nivel: "atencao", peso: 3, texto: `${faltam === 1 ? "Falta 1 post" : `Faltam ${faltam} posts`} para a meta da semana e ${daSemana.length ? `só ${n(daSemana.length, "pauta está marcada", "pautas estão marcadas")}` : "nenhuma pauta está marcada"} até domingo (${prazo}).` });
    else {
      const gravar = daSemana.filter(p => p.status === "pronta").length;
      sinais.push({ nivel: gravar && diasRestantes <= 3 ? "atencao" : "info", peso: 2, texto: `${faltam === 1 ? "Falta 1 post" : `Faltam ${faltam} posts`} para a meta e a semana já tem pauta marcada${gravar ? `; ${gravar === 1 ? "1 ainda não foi feita" : `${gravar} ainda não foram feitas`} (${prazo})` : ""}.` });
    }
  } else sinais.push({ nivel: "positivo", peso: 1, texto: `Meta da semana batida: ${n(noAr, "post", "posts")} no ar.` });
  if (atrasadas.length) sinais.push({ nivel: "atencao", peso: 2, texto: `${n(atrasadas.length, "pauta passou", "pautas passaram")} do dia marcado sem ir ao ar: ${atrasadas.slice(0, 3).map(p => `"${p.titulo}"`).join(", ")}.` });
  if (faltam === 0 && !daProxima.length) sinais.push({ nivel: "info", peso: 2, texto: `A próxima semana ainda não tem pauta marcada${canteiro.length ? `; há ${n(canteiro.length, "ideia", "ideias")} no canteiro` : ""}.` });

  // Semanas fechadas do período: quantas bateram a meta
  const semanas: Array<{ inicio: string; posts: number; bateu: boolean }> = [];
  for (let i = Math.min(12, Math.floor(e.dias / 7)); i >= 1; i--) {
    const a = inicio.getTime() - i * 7 * DIA;
    const posts = e.posts.filter(p => quando(p) >= a && quando(p) < a + 7 * DIA).length;
    semanas.push({ inicio: diaDe(new Date(a)), posts, bateu: posts >= META_POSTS });
  }
  const bateram = semanas.filter(s => s.bateu).length;
  if (e.conectado && semanas.length >= 3) {
    if (bateram <= semanas.length / 2) sinais.push({ nivel: "atencao", peso: 2, texto: `A meta de ${META_POSTS} posts foi batida em ${bateram} das últimas ${semanas.length} semanas fechadas.` });
    else if (bateram === semanas.length) sinais.push({ nivel: "positivo", peso: 2, texto: `Meta batida nas últimas ${semanas.length} semanas fechadas.` });
  }

  // ── O que os posts renderam ───────────────────────────────────────────────
  const porFormato = (["reel", "carrossel", "foto"] as Formato[]).map(f => {
    const a = maduros.filter(p => p.tipo === f), b = anterior.filter(p => p.tipo === f);
    return { formato: f, posts: a.length, posts_antes: b.length, alcance: arred(med(a, p => p.alcance)), alcance_antes: arred(med(b, p => p.alcance)), interacao_pct: arred(taxa(a)), salvos_e_envios: arred(med(a, p => p.salvos + p.envios)) };
  }).filter(f => f.posts || f.posts_antes);

  if (comparavel) {
    if (alcance != null && alcanceAnt) {
      const rel = (alcance - alcanceAnt) / alcanceAnt;
      if (Math.abs(rel) >= 0.15) {
        // De onde veio: o formato que mais mudou, se der para comparar.
        const mudou = porFormato.filter(f => f.posts >= 3 && f.posts_antes >= 3 && f.alcance != null && f.alcance_antes)
          .map(f => ({ ...f, rel: (f.alcance! - f.alcance_antes!) / f.alcance_antes! }))
          .filter(f => Math.sign(f.rel) === Math.sign(rel) && Math.abs(f.rel) >= 0.15)
          .sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel))[0];
        const origem = mudou ? ` O formato que mais mudou foi ${NOME[mudou.formato]}: ${fmt(mudou.alcance_antes!)} → ${fmt(mudou.alcance!)}.` : "";
        sinais.push({ nivel: rel < 0 ? "atencao" : "positivo", peso: Math.abs(rel) >= 0.25 ? 3 : 2, texto: `Alcance por post ${rel < 0 ? "caiu" : "subiu"} ${Math.abs(Math.round(rel * 100))}%: mediana de ${fmt(alcanceAnt)} para ${fmt(alcance)} contas.${origem}` });
      }
    }
    if (tx != null && txAnt) {
      const rel = (tx - txAnt) / txAnt;
      if (Math.abs(rel) >= 0.2) sinais.push({ nivel: rel < 0 ? "atencao" : "positivo", peso: 2, texto: `De cada 100 contas alcançadas, ${r1(tx).toString().replace(".", ",")} interagiram; antes eram ${r1(txAnt).toString().replace(".", ",")}.` });
    }
    const rA = reels(maduros), rB = reels(anterior), a = med(rA, p => p.assistido), b = med(rB, p => p.assistido);
    if (rA.length >= 3 && rB.length >= 3 && a != null && b) {
      const rel = (a - b) / b;
      if (Math.abs(rel) >= 0.2) sinais.push({ nivel: rel < 0 ? "atencao" : "positivo", peso: 2, texto: `Tempo médio assistido dos reels ${rel < 0 ? "caiu" : "subiu"} de ${Math.round(b)} s para ${Math.round(a)} s.` });
    }
  }

  // Contatos: o conteúdo está virando conversa comercial?
  if (e.conectado && maduros.length >= MINIMO) {
    const comentarios = atual.reduce((s, p) => s + p.comentarios, 0);
    if (!leads.length) sinais.push({ nivel: "atencao", peso: 2, texto: `${n(atual.length, "post", "posts")} e ${n(comentarios, "comentário", "comentários")} no período, e nenhum contato do Instagram entrou no CRM.` });
    else if (leads.length >= 3 && leads.length >= leadsAnt.length * 1.5) sinais.push({ nivel: "positivo", peso: 2, texto: `${leads.length} contatos do Instagram entraram no CRM, contra ${leadsAnt.length} no período anterior.` });
  }

  // Achados de 84 dias (formato, pergunta na legenda, horário): mais posts, base melhor que a do período.
  const longa = lerPosts(e.posts.filter(p => t - quando(p) >= MATURA), null, e.agora);
  const achados = longa.achados.map(a => ({
    achado: a.titulo, detalhe: a.texto,
    ...(a.acao?.tipo === "horario" ? { hora_sugerida: antesDoPico(a.acao.hora) } : {}),
    comparacao: a.barras?.map(b => ({ grupo: b.rotulo, alcance_mediano: Math.round(b.valor) })),
  }));
  for (const a of longa.achados.filter(x => x.id === "pergunta" || x.id === "horario")) sinais.push({ nivel: "info", peso: 1, texto: `${a.titulo} (últimos 84 dias).` });

  // Melhores e piores do período, com o motivo (ficha) quando houver
  const nota = notas(e.posts.filter(p => t - quando(p) <= 84 * DIA && t - quando(p) >= MATURA));
  const ordem = [...maduros].sort((a, b) => (nota.get(b.id) ?? 0) - (nota.get(a.id) ?? 0));
  const cartao = (p: PostLido) => ({
    post_id: p.id, formato: p.tipo, publicado: `${diaDe(p.t)} ${horaDe(p.t)}`, legenda: curta(p.legenda), link: p.link, nota: nota.get(p.id) ?? null,
    alcance: p.alcance, comentarios: p.comentarios, salvos_e_envios: p.salvos + p.envios, ...(p.tipo === "reel" && p.assistido ? { assistido_s: Math.round(p.assistido) } : {}),
    ...(p.ficha ? { por_que: p.ficha.resumo, gancho: p.ficha.gancho, repetir: p.ficha.repetir, evitar: p.ficha.evitar } : {}),
  });
  const metade = Math.min(3, Math.floor(ordem.length / 2));
  const melhor = ordem[0];
  if (melhor && ordem.length >= MINIMO && (nota.get(melhor.id) ?? 0) >= 1.5) sinais.push({ nivel: "positivo", peso: 2, texto: `O melhor do período foi o ${NOME[melhor.tipo]} "${curta(melhor.legenda, 60)}": ${fmt(melhor.alcance)} contas e ${n(melhor.comentarios, "comentário", "comentários")}.` });

  const pauta = (p: Pauta) => ({
    pauta_id: p.id, titulo: p.titulo, formato: TIPOS[p.tipo].nome.toLowerCase(), situacao: p.status === "sugerida" ? "ideia no canteiro" : p.status === "gravada" ? (p.programada ? "agendada no Instagram" : "gravada, falta postar") : "falta gravar",
    ...(p.publicar_em ? { postar: `${diaDe(p.publicar_em)} ${horaDe(p.publicar_em)}` } : {}),
    ...(p.segundos ? { segundos: p.segundos } : {}),
    ...(p.inspiracao ? { inspirada_em: { legenda: p.inspiracao.legenda, motivo: p.inspiracao.motivo } } : {}),
  });

  return {
    tipo: "obra",
    titulo: "Obra Digital",
    periodo: { de: diaDe(de), ate: diaDe(e.agora), dias: e.dias, comparado_com: { de: diaDe(deAnt), ate: diaDe(de) } },
    dados_suficientes: e.conectado && maduros.length >= MINIMO,
    numeros: [
      numero("Posts publicados", atual.length, anterior.length, "int"),
      numero("Alcance por post (mediana)", arred(alcance), arred(alcanceAnt), "int"),
      numero("Interações ÷ alcance", tx == null ? null : r2(tx), txAnt == null ? null : r2(txAnt), "pct"),
      numero("Comentários por post (mediana)", arred(med(maduros, p => p.comentarios)), arred(med(anterior, p => p.comentarios)), "int"),
      numero("Salvos e envios por post (mediana)", arred(med(maduros, p => p.salvos + p.envios)), arred(med(anterior, p => p.salvos + p.envios)), "int"),
      numero("Tempo assistido por reel (mediana)", arred(med(reels(maduros), p => p.assistido)), arred(med(reels(anterior), p => p.assistido)), "seg"),
      numero("Contatos do Instagram no CRM", leads.length, leadsAnt.length, "int"),
      numero("Vendas desses contatos", leads.filter(l => l.is_won).length, leadsAnt.filter(l => l.is_won).length, "int"),
    ],
    sinais: ordenarSinais(sinais).slice(0, 10),
    recortes: {
      agora: `${diaDe(e.agora)} ${horaDe(e.agora)} (Fortaleza)`,
      ...(e.conectado ? {} : { aviso: "Nenhum Instagram conectado à Obra Digital: só dá para ler a fila de pautas." }),
      ...(novos.length ? { posts_recentes: `${n(novos.length, "post tem", "posts têm")} menos de 2 dias e ficou fora das medianas, porque ainda está ganhando alcance.` } : {}),
      semana: { meta: META_POSTS, no_ar: noAr, faltam, termina: diaDe(new Date(fim.getTime() - 1)), marcadas: daSemana.map(pauta), atrasadas: atrasadas.slice(0, 5).map(pauta), marcadas_na_proxima: daProxima.map(pauta), ideias_de_reserva: e.reserva },
      sem_data: naFila.filter(p => !p.publicar_em).slice(0, 6).map(pauta),
      canteiro: canteiro.slice(0, 8).map(pauta),
      semanas_fechadas: semanas,
      por_formato: porFormato.map(f => ({ ...f, formato: PLURAL[f.formato] })),
      melhores: ordem.slice(0, metade).map(cartao),
      piores: metade ? ordem.slice(-metade).reverse().map(cartao) : [],
      achados_84_dias: achados,
      acoes_possiveis: ACOES_OBRA,
    },
    formato_resposta: COMO_DECIDIR,
  };
}

/** Busca a Obra Digital de uma pessoa (o dono, no conector) e devolve o pacote. */
export async function lerObra(db: Banco, dono: string, pessoa: string, dias = DIAS_OBRA, agora = new Date()): Promise<PacoteLeitura> {
  const [{ pautas, contagem }, { conexao, lidos }, reserva, leads] = await Promise.all([
    situacao(db, dono, pessoa, agora),
    postsLidos(db, dono, pessoa, Math.max(168, 2 * dias)),
    contarReserva(db, pessoa),
    db.from("gideon_lead_origem").select("is_won, created_at").eq("owner_id", dono).ilike("canal", "%insta%")
      .gte("created_at", new Date(agora.getTime() - 2 * dias * DIA).toISOString()).limit(1000),
  ]);
  if (leads.error) throw new Error(leads.error.message);
  return calcularLeituraObra({ dias, agora, conectado: !!conexao, posts: lidos, leads: (leads.data ?? []) as LeadObra[], pautas, contagem, reserva });
}
