import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { ErroGrupo, MAX_TEXTO_GRUPO, POST_COLUNAS, horaTexto, linhaParaPost, validarPost, type GrupoPost } from "@/lib/whatsapp-grupo/rules";
import { carregarGrupoConfig, criarPosts, criarSequencia, listarPosts } from "@/lib/whatsapp-grupo/server";
import { ErroFerramenta, type McpFerramenta } from "./protocol";

// ─────────────────────────────────────────────────────────────────────────────
// Grupo de WhatsApp pelo conector: o bot lê a agenda e agenda postagens (texto,
// imagem, enquete, evento) que a plataforma envia pelo AstraCalls. Só agenda
// depois de o dono aprovar os textos no chat.
// ─────────────────────────────────────────────────────────────────────────────

const db = () => createAdminSupabaseClientSemCache();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

const POSTAGEM_SCHEMA = {
  type: "object",
  properties: {
    tipo: { type: "string", enum: ["texto", "imagem", "enquete", "evento"] },
    titulo: { type: "string", maxLength: 80, description: "Rótulo interno no painel (ex.: \"Segunda do Anúncio\"). Não é enviado." },
    texto: { type: "string", maxLength: MAX_TEXTO_GRUPO, description: "texto: a mensagem. imagem: a legenda. enquete: a pergunta (até 255). evento: a descrição. Formatação do WhatsApp: *negrito* com UM asterisco, _itálico_." },
    imagem_url: { type: "string", description: "Só para imagem: URL https pública (ex.: a URL devolvida por salvar_criativo)." },
    enquete_opcoes: { type: "array", items: { type: "string", maxLength: 100 }, minItems: 2, maxItems: 12 },
    enquete_multipla: { type: "boolean", description: "true = permite marcar várias opções." },
    evento_nome: { type: "string", maxLength: 120 },
    evento_inicio: { type: "string", description: "Início do evento, ISO 8601 com fuso (ex.: 2027-01-14T19:00:00-03:00)." },
    evento_fim: { type: "string" },
    evento_link: { type: "string", description: "Link da chamada (https)." },
    evento_local: { type: "string" },
    evento_link_agenda: { type: "boolean", description: "Só evento: manda também um texto com data e link \"adicionar à agenda\" logo depois do evento (padrão false: o card nativo já tem o botão)." },
    agendada_para: { type: "string", description: "Quando a postagem sai, ISO 8601 com fuso de Fortaleza (-03:00)." },
  },
  required: ["tipo", "agendada_para"],
  additionalProperties: false,
} as const;

function resumo(p: GrupoPost) {
  return {
    id: p.id,
    quando: new Date(p.agendada_para).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
    agendada_para: p.agendada_para,
    tipo: p.tipo,
    titulo: p.titulo || null,
    status: p.status,
    texto: p.texto.length > 160 ? `${p.texto.slice(0, 160)}…` : p.texto,
    ...(p.enquete_opcoes ? { opcoes: p.enquete_opcoes } : {}),
    ...(p.evento_nome ? { evento: p.evento_nome, evento_inicio: p.evento_inicio } : {}),
    ...(p.sequencia_id ? { sequencia_id: p.sequencia_id, bloco: p.sequencia_ordem + 1 } : {}),
    ...(p.erro ? { erro: p.erro } : {}),
  };
}

function comoErro<T>(fn: () => Promise<T>): Promise<T> {
  return fn().catch((e) => {
    if (e instanceof ErroGrupo) throw new ErroFerramenta(e.message);
    throw e;
  });
}

export const FERRAMENTAS_GRUPO_WHATSAPP: McpFerramenta[] = [
  {
    name: "grupo_whatsapp_agenda",
    title: "Ver a agenda do grupo de WhatsApp",
    description:
      "Mostra o grupo conectado (nome, se o envio está ligado, sala aberta, boas-vindas) e as postagens agendadas, em rascunho, enviadas ou com falha num período. Use antes de agendar para não repetir dia, horário ou tema.",
    readOnly: true,
    inputSchema: {
      type: "object",
      properties: {
        de: { type: "string", description: "Início do período (ISO). Padrão: hoje." },
        ate: { type: "string", description: "Fim do período (ISO). Padrão: daqui a 35 dias." },
      },
      additionalProperties: false,
    },
    async handler(args, ctx) {
      const banco = db();
      const de = typeof args.de === "string" && !Number.isNaN(Date.parse(args.de)) ? new Date(args.de) : new Date(new Date().setHours(0, 0, 0, 0));
      const ate = typeof args.ate === "string" && !Number.isNaN(Date.parse(args.ate)) ? new Date(args.ate) : new Date(Date.now() + 35 * 86_400_000);
      const [config, posts] = await Promise.all([carregarGrupoConfig(banco, ctx.ownerId), listarPosts(banco, ctx.ownerId, { de, ate, limite: 300 })]);
      return {
        grupo: config.grupo_nome ?? "nenhum grupo escolhido ainda (o dono escolhe na Central do WhatsApp › Grupo)",
        envio_ligado: config.ativo,
        sala_aberta: config.sala_ativa ? `${DIAS[config.sala_dia]}, ${horaTexto(config.sala_inicio_min)} às ${horaTexto(config.sala_fim_min)}` : "desligada",
        boas_vindas: config.boas_vindas_ativa ? `diária, a partir das ${config.boas_vindas_hora}h` : "desligada",
        ultimo_erro: config.ultimo_erro,
        postagens: posts.map(resumo),
      };
    },
  },
  {
    name: "grupo_whatsapp_agendar",
    title: "Agendar postagens no grupo de WhatsApp",
    description:
      "Agenda de 1 a 40 postagens no grupo de WhatsApp (texto, imagem, enquete ou evento). Só chame depois de o dono aprovar os textos no chat. status=\"agendada\" (padrão depois da aprovação) faz a postagem sair sozinha na data; \"rascunho\" deixa para o dono revisar no painel. A plataforma envia no máximo uma postagem por minuto e só quando o envio do grupo está ligado no painel. Com sequencia=true, as postagens desta chamada viram UMA sequência (até 15 blocos): saem em ordem, a 3 segundos uma da outra, na data da primeira. Use sequência para dividir um conteúdo longo em blocos curtos (evita o \"Ler mais\") ou para emendar texto + enquete/evento. Não invente números, casos ou depoimentos.",
    inputSchema: {
      type: "object",
      properties: {
        postagens: { type: "array", minItems: 1, maxItems: 40, items: POSTAGEM_SCHEMA },
        status: { type: "string", enum: ["agendada", "rascunho"], description: "Vale para todas. Padrão: rascunho." },
        sequencia: { type: "boolean", description: "true = as postagens desta chamada formam uma sequência, na ordem enviada, com o horário da primeira." },
      },
      required: ["postagens"],
      additionalProperties: false,
    },
    async handler(args, ctx) {
      const lista = Array.isArray(args.postagens) ? (args.postagens as Record<string, unknown>[]) : [];
      if (!lista.length) throw new ErroFerramenta('Envie ao menos uma postagem em "postagens".');
      if (lista.length > 40) throw new ErroFerramenta("No máximo 40 postagens por chamada.");
      const status = args.status === "agendada" ? "agendada" : "rascunho";
      const banco = db();
      const criados = args.sequencia === true
        ? await comoErro(() => criarSequencia(banco, ctx.ownerId, { agendada_para: lista[0].agendada_para, titulo: lista[0].titulo, status, blocos: lista }, "claude"))
        : await comoErro(() => criarPosts(banco, ctx.ownerId, lista.map((p) => ({ ...p, status })), "claude"));
      const config = await carregarGrupoConfig(banco, ctx.ownerId);
      return {
        criadas: criados.length,
        status,
        postagens: criados.map(resumo),
        avisos: [
          ...(!config.grupo_jid ? ["Nenhum grupo escolhido: o dono precisa escolher o grupo na Central do WhatsApp › Grupo."] : []),
          ...(!config.ativo ? ["O envio do grupo está desligado no painel: nada sai até o dono ligar."] : []),
        ],
        painel: `${(process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://dash.genesycompany.com").replace(/\/$/, "")}/whatsapp?aba=grupo`,
      };
    },
  },
  {
    name: "grupo_whatsapp_editar",
    title: "Editar ou cancelar uma postagem do grupo",
    description:
      "Troca campos de uma postagem que ainda não saiu (envie só o que muda) ou muda o status: acao=\"agendar\", \"rascunho\" ou \"cancelar\". Postagem já enviada não muda.",
    inputSchema: {
      type: "object",
      properties: {
        postagem_id: { type: "string" },
        campos: { ...POSTAGEM_SCHEMA, required: [] },
        acao: { type: "string", enum: ["agendar", "rascunho", "cancelar"] },
      },
      required: ["postagem_id"],
      additionalProperties: false,
    },
    async handler(args, ctx) {
      const id = typeof args.postagem_id === "string" ? args.postagem_id.trim() : "";
      if (!UUID.test(id)) throw new ErroFerramenta('"postagem_id" inválido. Use grupo_whatsapp_agenda para ver os ids.');
      const banco = db();
      const { data } = await banco.from("wa_grupo_posts").select(POST_COLUNAS).eq("owner_id", ctx.ownerId).eq("id", id).maybeSingle();
      if (!data) throw new ErroFerramenta("Postagem não encontrada. Use grupo_whatsapp_agenda para ver os ids.");
      const atual = linhaParaPost(data);
      if (!["rascunho", "agendada", "falhou", "cancelada"].includes(atual.status)) throw new ErroFerramenta("Esta postagem já saiu ou está saindo agora.");
      const mudancas: Record<string, unknown> = {};
      if (args.campos && typeof args.campos === "object") {
        const juntos = { ...atual, ...(args.campos as Record<string, unknown>) } as unknown as Record<string, unknown>;
        try {
          const { status: _status, ...campos } = validarPost({ ...juntos, status: atual.status === "rascunho" ? "rascunho" : "agendada" });
          void _status;
          Object.assign(mudancas, campos, { tentativas: 0, erro: null, mensagem_id: null });
        } catch (e) {
          if (e instanceof ErroGrupo) throw new ErroFerramenta(e.message);
          throw e;
        }
      }
      if (args.acao === "agendar") Object.assign(mudancas, { status: "agendada", tentativas: 0, erro: null });
      if (args.acao === "rascunho") mudancas.status = "rascunho";
      if (args.acao === "cancelar") mudancas.status = "cancelada";
      if (!Object.keys(mudancas).length) throw new ErroFerramenta('Nada para mudar: envie "campos" ou "acao".');
      const { data: salva, error } = await banco.from("wa_grupo_posts").update(mudancas).eq("id", id).eq("owner_id", ctx.ownerId).select(POST_COLUNAS).single();
      if (error || !salva) throw new Error(error?.message ?? "Falha ao salvar");
      return resumo(linhaParaPost(salva));
    },
  },
];
