import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { lpUrlPublica } from "@/lib/lp/host";
import { CAMPOS_COPY, ErroCopy, copyDoConteudo, guiaDaCopy, lerCopy } from "@/lib/lp/copy";
import { PAGINA_COLUNAS, PASTA_COLUNAS, integracoesDaPasta, limparCachePublico, linhaParaPagina, linhaParaPastaInterna, type PaginaInterna, type PastaInterna } from "@/lib/lp/server";
import { slugLivre } from "@/lib/lp/slug";
import { conteudoInicial, ehModelo, faltaParaPublicar, itensDoPadrao, linkDaChamada, normalizarConteudo, type LpConteudo } from "@/lib/lp/types";
import { ErroFerramenta, type McpFerramenta } from "./protocol";

// ─────────────────────────────────────────────────────────────────────────────
// Landing pages pelo conector: o bot lê o guia, escreve a copy nos 7 blocos e
// cria a página em rascunho. Nunca publica, não mexe em imagens nem em
// integrações: isso fica com o dono, no painel.
// ─────────────────────────────────────────────────────────────────────────────

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAINEL = (process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://dash.genesycompany.com").replace(/\/$/, "");
const linkEditor = (id: string) => `${PAINEL}/landing-pages/${id}`;

const db = () => createAdminSupabaseClientSemCache();

function comoErro<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ErroCopy) throw new ErroFerramenta(e.message);
    throw e;
  }
}

function id(args: Record<string, unknown>, campo: string): string | undefined {
  const v = args[campo];
  if (v === undefined || v === null || v === "") return undefined;
  if (typeof v !== "string" || !UUID.test(v.trim())) throw new ErroFerramenta(`"${campo}" não é um id válido. Use listar_landing_pages para ver os ids.`);
  return v.trim();
}

async function paginaDoDono(ownerId: string, paginaId: string): Promise<PaginaInterna> {
  const { data, error } = await db().from("lp_paginas").select(PAGINA_COLUNAS).eq("owner_id", ownerId).eq("id", paginaId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new ErroFerramenta("Landing page não encontrada. Use listar_landing_pages para ver os ids.");
  return linhaParaPagina(data);
}

/** Acha a pasta do cliente (por id, por cliente da carteira ou por nome) ou cria uma. */
async function resolverPasta(ownerId: string, args: Record<string, unknown>): Promise<{ pasta: PastaInterna; criada: boolean }> {
  const banco = db();
  const pastaId = id(args, "pasta_id");
  const clienteId = id(args, "cliente_id");
  const nome = typeof args.cliente_nome === "string" ? args.cliente_nome.trim().slice(0, 80) : "";
  if (pastaId) {
    const { data } = await banco.from("lp_pastas").select(PASTA_COLUNAS).eq("owner_id", ownerId).eq("id", pastaId).maybeSingle();
    if (!data) throw new ErroFerramenta("Pasta não encontrada. Use listar_landing_pages para ver as pastas.");
    return { pasta: linhaParaPastaInterna(data), criada: false };
  }
  let nomePasta = nome;
  if (clienteId) {
    const { data: cliente } = await banco.from("agency_clients").select("id,name").eq("user_id", ownerId).eq("id", clienteId).maybeSingle();
    if (!cliente) throw new ErroFerramenta("Cliente não encontrado. Use listar_clientes para ver os ids.");
    const { data: existente } = await banco.from("lp_pastas").select(PASTA_COLUNAS).eq("owner_id", ownerId).eq("agency_client_id", clienteId).limit(1).maybeSingle();
    if (existente) return { pasta: linhaParaPastaInterna(existente), criada: false };
    nomePasta = String(cliente.name ?? "").trim().slice(0, 80);
  }
  if (!nomePasta) throw new ErroFerramenta('Diga de quem é a página: "pasta_id", "cliente_id" (listar_clientes) ou "cliente_nome".');
  const { data: todas } = await banco.from("lp_pastas").select(PASTA_COLUNAS).eq("owner_id", ownerId);
  const igual = (a: string) => a.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const achada = (todas ?? []).find((p) => igual(String(p.nome ?? "")) === igual(nomePasta));
  if (achada) return { pasta: linhaParaPastaInterna(achada), criada: false };
  const { data: nova, error } = await banco
    .from("lp_pastas")
    .insert({ owner_id: ownerId, nome: nomePasta, agency_client_id: clienteId ?? null, marca: { cliente_nome: nomePasta } })
    .select(PASTA_COLUNAS)
    .single();
  if (error || !nova) throw new Error(error?.message ?? "Falha ao criar a pasta");
  return { pasta: linhaParaPastaInterna(nova), criada: true };
}

/** O que ainda depende do dono no painel, para o bot avisar. */
function pendencias(pagina: PaginaInterna): string[] {
  const c = pagina.conteudo;
  const lista: string[] = [];
  if (!c.fundo_url) lista.push("Imagem de fundo da primeira tela");
  if (!c.empreendimento_imagens.length) lista.push("Fotos da fachada (bloco 2)");
  if (!c.galeria.length) lista.push("Fotos das áreas comuns (bloco 4; sem fotos o bloco não aparece)");
  if (!c.logo_url) lista.push("Logomarca do cliente");
  if (!pagina.meta_pixel_id) lista.push("Pixel do Meta");
  if (c.chamada === "whatsapp") {
    if (!linkDaChamada(c)) lista.push("Link do WhatsApp (bloco 5; sem ele a página não publica)");
  } else {
    if (!pagina.webhook_url) lista.push("Webhook para o CRM do cliente");
    if (!c.whatsapp_numero) lista.push("WhatsApp do atendimento (botão depois do cadastro)");
  }
  lista.push("Revisar na prévia e publicar");
  return lista;
}

function resumoPagina(p: PaginaInterna) {
  return { id: p.id, nome: p.nome, modelo: p.modelo, publicada: p.publicado, link_editor: linkEditor(p.id), link_publico: lpUrlPublica(p.slug) };
}

const COPY_SCHEMA = {
  type: "object",
  description: "A copy nos campos do guia_landing_page. Na criação, envie todos os obrigatórios; na edição, só os que mudam.",
  properties: Object.fromEntries(
    CAMPOS_COPY.map((f) => {
      const descricao = `${f.bloco}. ${f.como}${f.ideal ? ` Ideal até ${f.ideal} caracteres.` : ""}`;
      if (f.tipo === "texto") return [f.chave, { type: "string", maxLength: f.max, description: descricao }];
      if (f.tipo === "link") return [f.chave, { type: "string", maxLength: f.max, description: descricao }];
      if (f.tipo === "opcao") return [f.chave, { type: "string", enum: [...(f.opcoes ?? [])], description: descricao }];
      if (f.tipo === "lista") return [f.chave, { type: "array", items: { type: "string", maxLength: 60 }, description: descricao }];
      if (f.tipo === "precos") return [f.chave, { type: "array", maxItems: 2, description: descricao, items: { type: "object", properties: { rotulo: { type: "string", maxLength: 40 }, valor: { type: "string", maxLength: 24 } }, required: ["rotulo", "valor"] } }];
      if (f.tipo === "numeros") return [f.chave, { type: "array", description: descricao, items: { type: "object", properties: { valor: { type: "string", maxLength: 24 }, rotulo: { type: "string", maxLength: 40 } }, required: ["valor", "rotulo"] } }];
      if (f.tipo === "diferenciais") return [f.chave, { type: "array", description: descricao, items: { type: "object", properties: { icone: { type: "string" }, titulo: { type: "string", maxLength: 60 }, texto: { type: "string", maxLength: 140 } }, required: ["titulo"] } }];
      return [f.chave, { type: "array", description: descricao, items: { type: "object", properties: { pergunta: { type: "string", maxLength: 120 }, opcoes: { type: "array", items: { type: "string", maxLength: 60 } } }, required: ["pergunta", "opcoes"] } }];
    }),
  ),
  additionalProperties: false,
} as const;

export const FERRAMENTAS_LANDING_PAGES: McpFerramenta[] = [
  {
    name: "guia_landing_page",
    title: "Guia da copy de landing page",
    description:
      "LEIA ANTES de escrever qualquer copy de landing page (LP). Devolve a estrutura exata das páginas da Genesy (7 blocos), o nome e o limite de caracteres de cada campo, as regras de copy, os ícones, os modelos e um exemplo. A copy entregue ao dono segue sempre essa estrutura.",
    readOnly: true,
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    async handler() {
      return guiaDaCopy();
    },
  },
  {
    name: "listar_landing_pages",
    title: "Listar landing pages",
    description: "Pastas de clientes do módulo de landing pages e as páginas de cada uma (id, modelo, se está publicada, links, visitas e leads). Mostra também o que o padrão do cliente já traz (logomarca, pixel, webhook).",
    readOnly: true,
    inputSchema: { type: "object", properties: { pasta_id: { type: "string", description: "Só as páginas desta pasta (opcional)." } }, additionalProperties: false },
    async handler(args, ctx) {
      const banco = db();
      const pastaId = id(args, "pasta_id");
      const [{ data: pastas, error }, { data: paginas }] = await Promise.all([
        banco.from("lp_pastas").select(PASTA_COLUNAS).eq("owner_id", ctx.ownerId).order("nome"),
        banco.from("lp_paginas").select(PAGINA_COLUNAS).eq("owner_id", ctx.ownerId).order("updated_at", { ascending: false }).limit(300),
      ]);
      if (error) throw new Error(error.message);
      const lista = (paginas ?? []).map(linhaParaPagina).filter((p) => !pastaId || p.pasta_id === pastaId);
      const ids = lista.map((p) => p.id);
      const visitas = new Map<string, number>();
      const leads = new Map<string, number>();
      if (ids.length) {
        const [{ data: v }, { data: l }] = await Promise.all([
          banco.from("lp_visitas_dia").select("pagina_id, visitas").in("pagina_id", ids).limit(50000),
          banco.from("lp_leads").select("pagina_id").in("pagina_id", ids).limit(50000),
        ]);
        for (const r of v ?? []) visitas.set(r.pagina_id, (visitas.get(r.pagina_id) ?? 0) + (Number(r.visitas) || 0));
        for (const r of l ?? []) leads.set(r.pagina_id, (leads.get(r.pagina_id) ?? 0) + 1);
      }
      return {
        pastas: (pastas ?? [])
          .map(linhaParaPastaInterna)
          .filter((p) => !pastaId || p.id === pastaId)
          .map((p) => ({
            pasta_id: p.id,
            cliente: p.nome,
            cliente_id: p.agency_client_id,
            padrao_do_cliente: { logomarca: Boolean(p.marca.logo_url), cores: Boolean(p.marca.cor), pixel: Boolean(p.meta_pixel_id), webhook: Boolean(p.webhook_url), itens_preenchidos: itensDoPadrao(p) },
            paginas: lista.filter((pg) => pg.pasta_id === p.id).map((pg) => ({ ...resumoPagina(pg), visitas: visitas.get(pg.id) ?? 0, leads: leads.get(pg.id) ?? 0 })),
          })),
      };
    },
  },
  {
    name: "ver_landing_page",
    title: "Ver landing page",
    description: "A copy atual de uma landing page, nos campos do guia, e o que ainda falta o dono fazer no painel. Use antes de editar_landing_page.",
    readOnly: true,
    inputSchema: { type: "object", properties: { pagina_id: { type: "string" } }, required: ["pagina_id"], additionalProperties: false },
    async handler(args, ctx) {
      const pagina = await paginaDoDono(ctx.ownerId, id(args, "pagina_id") ?? "");
      return { ...resumoPagina(pagina), copy: copyDoConteudo(pagina.conteudo), falta_no_painel: pendencias(pagina) };
    },
  },
  {
    name: "criar_landing_page",
    title: "Criar landing page",
    description:
      "Cria uma landing page EM RASCUNHO na pasta do cliente, já com a copy aplicada num dos três modelos. Só chame depois de o dono aprovar a copy no chat. Nunca publica: imagens, pixel, webhook e a publicação ficam com o dono, no painel. A página herda o padrão do cliente (logomarca, cores, pixel, webhook), quando existir. Texto acima do limite volta como erro para você reescrever.",
    inputSchema: {
      type: "object",
      properties: {
        nome: { type: "string", maxLength: 120, description: "Nome interno da página, normalmente o do empreendimento. Vira o endereço inicial." },
        modelo: { type: "string", enum: ["lancamento", "alto_padrao", "oferta"], description: "lancamento: na planta, tráfego frio. alto_padrao: imóvel pronto ou de luxo. oferta: condição forte (MCMV, feirão, tabela)." },
        pasta_id: { type: "string", description: "Pasta do cliente (listar_landing_pages). Ou use cliente_id / cliente_nome." },
        cliente_id: { type: "string", description: "Cliente da carteira (listar_clientes). Usa a pasta dele ou cria uma." },
        cliente_nome: { type: "string", maxLength: 80, description: "Nome do cliente, se ele não estiver na carteira. Usa a pasta com esse nome ou cria uma." },
        copy: COPY_SCHEMA,
      },
      required: ["nome", "modelo", "copy"],
      additionalProperties: false,
    },
    async handler(args, ctx) {
      const nome = typeof args.nome === "string" ? args.nome.trim().slice(0, 120) : "";
      if (!nome) throw new ErroFerramenta('Informe "nome".');
      if (!ehModelo(args.modelo)) throw new ErroFerramenta('"modelo" precisa ser um de: lancamento, alto_padrao, oferta.');
      const modelo = args.modelo;
      const copy = comoErro(() => lerCopy(args.copy, true));
      const { pasta, criada } = await resolverPasta(ctx.ownerId, args);
      const banco = db();
      const conteudo: LpConteudo = normalizarConteudo({ ...conteudoInicial(modelo, pasta.marca, pasta.nome, true), ...copy.conteudo, ...(pasta.marca.rodape && !copy.conteudo.rodape ? { rodape: pasta.marca.rodape } : {}) }, modelo);
      const { data, error } = await banco
        .from("lp_paginas")
        .insert({ owner_id: ctx.ownerId, pasta_id: pasta.id, nome, slug: await slugLivre(banco, nome), modelo, conteudo, publicado: false, ...integracoesDaPasta(pasta) })
        .select(PAGINA_COLUNAS)
        .single();
      if (error || !data) throw new Error(error?.message ?? "Falha ao criar a página");
      const pagina = linhaParaPagina(data);
      return {
        ...resumoPagina(pagina),
        cliente: pasta.nome,
        pasta_criada: criada,
        avisos: copy.avisos,
        falta_no_painel: pendencias(pagina),
        diga_ao_dono: "A página está em rascunho. Mande o link do editor e a lista do que falta.",
      };
    },
  },
  {
    name: "editar_landing_page",
    title: "Editar a copy de uma landing page",
    description:
      "Troca textos de uma landing page. Envie em copy só os campos que mudam (nomes do guia); o resto fica como está. Não mexe em imagens, cores nem integrações. Se a página estiver publicada, a mudança vai ao ar na hora: confirme com o dono e envie confirmado=true.",
    inputSchema: {
      type: "object",
      properties: {
        pagina_id: { type: "string" },
        copy: COPY_SCHEMA,
        confirmado: { type: "boolean", description: "Obrigatório (true) quando a página está publicada, depois de o dono confirmar." },
      },
      required: ["pagina_id", "copy"],
      additionalProperties: false,
    },
    async handler(args, ctx) {
      const pagina = await paginaDoDono(ctx.ownerId, id(args, "pagina_id") ?? "");
      const copy = comoErro(() => lerCopy(args.copy, false));
      const mudou = Object.keys(copy.conteudo);
      if (!mudou.length) throw new ErroFerramenta("Nenhum campo para alterar. Envie em copy os campos que mudam.");
      if (pagina.publicado && args.confirmado !== true) {
        throw new ErroFerramenta("Esta página está publicada: a mudança vai ao ar na hora. Mostre ao dono o que vai mudar e, com o sim dele, chame de novo com confirmado=true.");
      }
      const conteudo = normalizarConteudo({ ...pagina.conteudo, ...copy.conteudo }, pagina.modelo);
      const falta = pagina.publicado ? faltaParaPublicar(conteudo) : null;
      if (falta) throw new ErroFerramenta(`A página está no ar. ${falta} Envie "whatsapp_link" junto.`);
      const { data, error } = await db().from("lp_paginas").update({ conteudo }).eq("id", pagina.id).eq("owner_id", ctx.ownerId).select(PAGINA_COLUNAS).single();
      if (error || !data) throw new Error(error?.message ?? "Falha ao salvar");
      limparCachePublico(pagina.slug);
      const salva = linhaParaPagina(data);
      return { ...resumoPagina(salva), campos_alterados: CAMPOS_COPY.filter((f) => mudou.includes(f.interno)).map((f) => f.chave), avisos: copy.avisos, no_ar: salva.publicado };
    },
  },
];
