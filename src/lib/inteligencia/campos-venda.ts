// ─────────────────────────────────────────────────────────────────────────────
// Campos da venda que alimentam a Inteligência Imobiliária.
//
// Fonte única das opções (valor gravado no banco + rótulo da tela). Usado pelo
// cadastro manual do VGV, pelo formulário público /venda/[slug], pela API e
// pelas agregações do módulo. Os valores batem com os CHECKs da migration
// 20261210120000_inteligencia_imobiliaria.sql.
// ─────────────────────────────────────────────────────────────────────────────

export interface OpcaoCampo<T extends string = string> { value: T; label: string }

const opcoes = <T extends string>(lista: ReadonlyArray<readonly [T, string]>): OpcaoCampo<T>[] => lista.map(([value, label]) => ({ value, label }));

export const TIPOLOGIAS = opcoes([
  ["studio", "Studio"], ["um_quarto", "1 quarto"], ["dois_quartos", "2 quartos"], ["tres_quartos", "3 quartos"],
  ["quatro_mais", "4 quartos ou mais"], ["casa", "Casa"], ["cobertura", "Cobertura"], ["lote", "Lote"], ["comercial", "Sala comercial"],
] as const);

export const ESTAGIOS = opcoes([["na_planta", "Na planta"], ["em_obra", "Em obra"], ["pronto", "Pronto"]] as const);

export const FINALIDADES = opcoes([
  ["morar", "Morar"], ["investir_temporada", "Investir: temporada"], ["investir_aluguel", "Investir: aluguel fixo"], ["segunda_residencia", "Segunda residência"],
] as const);

export const COMPOSICOES = opcoes([["sozinho", "Sozinho"], ["casal", "Casal"], ["casal_filhos", "Casal com filhos"], ["outro", "Outro"]] as const);

export const PAGAMENTOS = opcoes([
  ["financiamento", "Financiamento bancário"], ["direto_construtora", "Direto com a construtora"], ["a_vista", "À vista"], ["mcmv", "Minha Casa, Minha Vida"], ["permuta", "Permuta"],
] as const);

export const CANAIS = opcoes([
  ["anuncio_formulario", "Anúncio com formulário"], ["direct_instagram", "Direct do Instagram"], ["whatsapp", "WhatsApp"], ["site_lp", "Site ou landing page"],
  ["indicacao", "Indicação"], ["portal", "Portal imobiliário"], ["plantao", "Plantão de vendas"], ["outro", "Outro"],
] as const);

export const MOTIVOS = opcoes([
  ["localizacao", "Localização"], ["preco_condicao", "Preço ou condição"], ["valorizacao", "Valorização"], ["vista", "Vista"],
  ["lazer", "Lazer do condomínio"], ["prazo_entrega", "Prazo de entrega"], ["outro", "Outro"],
] as const);

export const UFS = ["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"] as const;

export type Tipologia = (typeof TIPOLOGIAS)[number]["value"];
export type Estagio = (typeof ESTAGIOS)[number]["value"];
export type Finalidade = (typeof FINALIDADES)[number]["value"];
export type Composicao = (typeof COMPOSICOES)[number]["value"];
export type Pagamento = (typeof PAGAMENTOS)[number]["value"];
export type Canal = (typeof CANAIS)[number]["value"];
export type Motivo = (typeof MOTIVOS)[number]["value"];

/** Campos novos da venda, como vão para o banco. */
export interface CamposInteligenciaVenda {
  property_type: Tipologia | null;
  private_area_m2: number | null;
  property_city: string | null;
  neighborhood: string | null;
  construction_stage: Estagio | null;
  buyer_city: string | null;
  buyer_state: string | null;
  buyer_country: string | null;
  buyer_age: number | null;
  purchase_purpose: Finalidade | null;
  household: Composicao | null;
  payment_method: Pagamento | null;
  down_payment_percentage: number | null;
  lead_channel: Canal | null;
  purchase_reason: Motivo | null;
}

export const CAMPOS_INTELIGENCIA_VAZIOS: CamposInteligenciaVenda = {
  property_type: null, private_area_m2: null, property_city: null, neighborhood: null, construction_stage: null,
  buyer_city: null, buyer_state: null, buyer_country: null, buyer_age: null, purchase_purpose: null, household: null,
  payment_method: null, down_payment_percentage: null, lead_channel: null, purchase_reason: null,
};

/** Os que o formulário público exige (um toque cada, menos a cidade do comprador). */
export const CAMPOS_OBRIGATORIOS_PUBLICO: Array<{ campo: keyof CamposInteligenciaVenda; rotulo: string }> = [
  { campo: "property_type", rotulo: "a tipologia do imóvel" },
  { campo: "construction_stage", rotulo: "o estágio da obra" },
  { campo: "buyer_city", rotulo: "onde o comprador mora" },
  { campo: "purchase_purpose", rotulo: "para que o comprador comprou" },
  { campo: "payment_method", rotulo: "a forma de pagamento" },
  { campo: "lead_channel", rotulo: "por onde o comprador chegou" },
];

export const CIDADES_IMOVEL = ["João Pessoa", "Cabedelo", "Conde", "Bayeux", "Santa Rita", "Lucena"] as const;

export function rotuloDe(lista: ReadonlyArray<OpcaoCampo>, value: string | null | undefined) {
  return lista.find((item) => item.value === value)?.label ?? null;
}

function texto(value: unknown, max: number) {
  if (typeof value !== "string") return null;
  const clean = value.replace(/\s+/g, " ").trim().slice(0, max);
  return clean || null;
}

function escolha<T extends string>(lista: ReadonlyArray<OpcaoCampo<T>>, value: unknown, rotulo: string): T | null {
  if (value === undefined || value === null || value === "") return null;
  const found = lista.find((item) => item.value === value);
  if (!found) throw Object.assign(new Error(`Opção inválida em ${rotulo}`), { status: 400 });
  return found.value;
}

function numero(value: unknown, rotulo: string, min: number, max: number, inteiro = false) {
  if (value === undefined || value === null || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(String(value).replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < min || parsed > max) throw Object.assign(new Error(`Valor inválido em ${rotulo}`), { status: 400 });
  return inteiro ? Math.round(parsed) : Math.round(parsed * 100) / 100;
}

/** Lê e valida os campos novos de um corpo de requisição. Campos ausentes viram null. */
export function lerCamposInteligencia(body: Record<string, unknown>): CamposInteligenciaVenda {
  const uf = texto(body.buyer_state, 2)?.toUpperCase() ?? null;
  if (uf && !(UFS as readonly string[]).includes(uf)) throw Object.assign(new Error("UF do comprador inválida"), { status: 400 });
  const pais = texto(body.buyer_country, 80);
  return {
    property_type: escolha(TIPOLOGIAS, body.property_type, "tipologia"),
    private_area_m2: numero(body.private_area_m2, "área privativa", 1, 99_999),
    property_city: texto(body.property_city, 80),
    neighborhood: texto(body.neighborhood, 120),
    construction_stage: escolha(ESTAGIOS, body.construction_stage, "estágio da obra"),
    buyer_city: texto(body.buyer_city, 120),
    buyer_state: uf,
    buyer_country: pais ?? (uf ? "Brasil" : null),
    buyer_age: numero(body.buyer_age, "idade do comprador", 18, 110, true),
    purchase_purpose: escolha(FINALIDADES, body.purchase_purpose, "finalidade"),
    household: escolha(COMPOSICOES, body.household, "com quem vai usar"),
    payment_method: escolha(PAGAMENTOS, body.payment_method, "forma de pagamento"),
    down_payment_percentage: numero(body.down_payment_percentage, "entrada", 0, 100),
    lead_channel: escolha(CANAIS, body.lead_channel, "canal"),
    purchase_reason: escolha(MOTIVOS, body.purchase_reason, "motivo da compra"),
  };
}

/** Primeiro campo obrigatório do formulário público que ficou vazio, ou null. */
export function faltandoNoPublico(campos: CamposInteligenciaVenda) {
  return CAMPOS_OBRIGATORIOS_PUBLICO.find(({ campo }) => campos[campo] === null || campos[campo] === "")?.rotulo ?? null;
}

/** Normaliza nomes de bairro e cidade para comparar ("Manaíra" = "MANAIRA"). */
export function chaveLugar(value: string | null | undefined) {
  return (value ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** O Postgres devolve numeric como texto: converte os campos numéricos novos. */
export function numerosDaVenda<T extends { private_area_m2?: unknown; down_payment_percentage?: unknown; buyer_age?: unknown }>(row: T) {
  const n = (value: unknown) => value === null || value === undefined || value === "" ? null : Number(value);
  return { ...row, private_area_m2: n(row.private_area_m2), down_payment_percentage: n(row.down_payment_percentage), buyer_age: n(row.buyer_age) };
}

/** Como lerCamposInteligencia, mas só com as chaves que vieram no corpo (edição parcial não apaga o resto). */
export function lerCamposPresentes(body: Record<string, unknown>): Partial<CamposInteligenciaVenda> {
  const lidos = lerCamposInteligencia(body);
  const presentes = (Object.keys(CAMPOS_INTELIGENCIA_VAZIOS) as Array<keyof CamposInteligenciaVenda>).filter((key) => key in body);
  if (presentes.includes("buyer_state") && !presentes.includes("buyer_country") && lidos.buyer_country) presentes.push("buyer_country");
  return Object.fromEntries(presentes.map((key) => [key, lidos[key]])) as Partial<CamposInteligenciaVenda>;
}
