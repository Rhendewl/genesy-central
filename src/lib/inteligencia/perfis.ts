// ─────────────────────────────────────────────────────────────────────────────
// Conteúdo editorial do módulo: perfis de comprador, roteiros de abordagem e o
// "por que vende" de cada tipologia. Montado com dados públicos de João Pessoa
// (Creci 360°, FipeZAP, IVV, imprensa local) e a prática da Genesy. Os números
// que aparecem aqui são citados com a fonte; o peso real de cada perfil vem
// das vendas registradas no VGV.
// ─────────────────────────────────────────────────────────────────────────────

export type PerfilId = "investidor" | "alto_padrao" | "familia" | "primeiro_imovel";

export interface PerfilComprador {
  id: PerfilId;
  etiqueta: string;
  nome: string;
  quem: string;
  cor: string;
  itens: Array<{ k: string; v: string }>;
  porque: string;
  bairros: string[];
  /** Como reconhecer este perfil nas vendas do VGV. */
  finalidades: string[];
  pagamentos: string[];
  passos: Array<{ k: string; v: string }>;
  porqueAbordar: string;
}

export const PERFIS: PerfilComprador[] = [
  {
    id: "investidor", etiqueta: "Investidor", nome: "Investidor de fora", quem: "Sudeste, estados vizinhos e exterior", cor: "#27a3ff",
    itens: [
      { k: "O que compra", v: "Studio e 1 quarto na orla, na planta ou em obra" },
      { k: "Como paga", v: "Entrada e parcelas direto com a construtora" },
      { k: "O que decide", v: "Renda de temporada, valorização e confiança na construtora" },
      { k: "Como chega", v: "Pelo digital, antes de pisar em João Pessoa" },
    ],
    porque: "João Pessoa está entre as capitais que mais valorizam e entre os destinos mais buscados para viagem: o imóvel vira renda de temporada.",
    bairros: ["Cabo Branco", "Manaíra", "Bessa"],
    finalidades: ["investir_temporada", "investir_aluguel"], pagamentos: ["direto_construtora"],
    passos: [
      { k: "Anúncio", v: "Formulário para Portugal, EUA, Reino Unido e Sudeste" },
      { k: "Gancho", v: "Renda de temporada e valorização da cidade" },
      { k: "Formato", v: "Vídeo do corretor explicando a conta" },
      { k: "Primeiro contato", v: "WhatsApp em até 5 minutos, depois videochamada com tour" },
    ],
    porqueAbordar: "Compra sem visitar: precisa confiar em quem vende antes de transferir dinheiro.",
  },
  {
    id: "alto_padrao", etiqueta: "Alto padrão", nome: "Quem se muda para JP", quem: "Renda alta, de outros estados", cor: "#27f2e6",
    itens: [
      { k: "O que compra", v: "Apartamentos grandes e casas acima de R$ 3 mi" },
      { k: "Como paga", v: "À vista ou com permuta" },
      { k: "O que decide", v: "Vista, segurança, localização e qualidade de vida" },
      { k: "Como chega", v: "Conversa direta com o corretor" },
    ],
    porque: "Busca qualidade de vida no litoral, com m² ainda abaixo das capitais do Sul e do Sudeste.",
    bairros: ["Cabo Branco", "Altiplano Cabo Branco", "Jardim Oceania"],
    finalidades: ["morar", "segunda_residencia"], pagamentos: ["a_vista", "permuta"],
    passos: [
      { k: "Anúncio", v: "Reels com objetivo de conversa no direct" },
      { k: "Gancho", v: "Vista, exclusividade e o bairro" },
      { k: "Formato", v: "Vídeo do imóvel com o corretor" },
      { k: "Primeiro contato", v: "Corretor sênior responde no direct e agenda visita" },
    ],
    porqueAbordar: "Nesse nível o comprador quer falar com uma pessoa: conversa no direct costuma sair mais barata que formulário.",
  },
  {
    id: "familia", etiqueta: "Moradia", nome: "Família local", quem: "Paraibanos que trocam de imóvel", cor: "#fe7b4a",
    itens: [
      { k: "O que compra", v: "2 quartos, faixa de R$ 350 a 700 mil" },
      { k: "Como paga", v: "Financiamento bancário com FGTS" },
      { k: "O que decide", v: "Parcela que cabe no bolso, escola e trajeto" },
      { k: "Como chega", v: "Formulário de anúncio e indicação" },
    ],
    porque: "2 quartos liderou as vendas de maio (37,7%) e a faixa de R$ 350 a 700 mil concentrou 58% das unidades novas em setembro.",
    bairros: ["Manaíra", "Bessa", "Brisamar"],
    finalidades: ["morar"], pagamentos: ["financiamento"],
    passos: [
      { k: "Anúncio", v: "Formulário com estático" },
      { k: "Gancho", v: "Parcela e condição de pagamento" },
      { k: "Formato", v: "Estático com preço visível" },
      { k: "Primeiro contato", v: "Simulação de financiamento já na primeira conversa" },
    ],
    porqueAbordar: "Decide pela parcela: mostrar o valor cedo filtra quem pode comprar e acelera a visita.",
  },
  {
    id: "primeiro_imovel", etiqueta: "Primeiro imóvel", nome: "Sair do aluguel", quem: "Renda do Minha Casa, Minha Vida", cor: "#a3e635",
    itens: [
      { k: "O que compra", v: "Apartamento compacto na faixa do MCMV" },
      { k: "Como paga", v: "Financiamento Caixa com subsídio" },
      { k: "O que decide", v: "Valor da entrada e da parcela" },
      { k: "Como chega", v: "Anúncio com formulário" },
    ],
    porque: "O MCMV vendeu mais da metade das unidades da Paraíba entre dez/25 e jul/26 e vende mais rápido que os outros segmentos.",
    bairros: ["Jardim Cidade Universitária", "Portal do Sol", "Torre"],
    finalidades: ["morar"], pagamentos: ["mcmv"],
    passos: [
      { k: "Anúncio", v: "Formulário com estático" },
      { k: "Gancho", v: "Troque o aluguel pela parcela" },
      { k: "Formato", v: "Estático com o valor da parcela" },
      { k: "Primeiro contato", v: "Pré-análise de crédito e lista de documentos" },
    ],
    porqueAbordar: "É o maior grupo em unidades e decide por entrada e parcela. Resolver o crédito cedo evita lead perdido.",
  },
];

export const PORQUE_TIPOLOGIA: Record<string, { rotulo: string; porque: string }> = {
  apartamento: { rotulo: "Apartamento", porque: "É o produto da cidade: atende quem mora e quem investe. O de 2 quartos é o carro-chefe da moradia." },
  studio: { rotulo: "Studio", porque: "Compacto é produto de investimento: atende quem compra para alugar por temporada, e a orla concentra esses lançamentos." },
  outros: { rotulo: "Casas e outros", porque: "Casas e lotes pesam pouco no volume de novos, mas puxam o ticket médio para cima no alto padrão." },
};

export const PORQUE_PARTICIPACAO: Record<string, string> = {
  "participacao_faixa_preco:350_700_mil": "Anuncie com preço ou parcela visível nessa faixa: é onde está a maior parte dos compradores.",
  "participacao_estagio:em_obra": "Obra em andamento vende com prova visual: vídeo do canteiro e data de entrega.",
  "participacao_programa:mcmv": "Vende mais unidades e mais rápido; os demais segmentos têm ticket maior.",
  "participacao_dormitorios:dois_quartos": "Tipologia de moradia: quem compra para morar com a família.",
};

export const ROTULO_PARTICIPACAO: Record<string, string> = {
  "participacao_faixa_preco:350_700_mil": "Faixa de R$ 350 a 700 mil",
  "participacao_estagio:em_obra": "Imóveis em construção",
  "participacao_programa:mcmv": "Minha Casa, Minha Vida",
  "participacao_dormitorios:dois_quartos": "2 quartos",
};

export const GANCHOS = [
  { nome: "Preço ou condição", exemplo: "Entrada facilitada, parcelas, \"a partir de\"" },
  { nome: "Localização", exemplo: "Vista mar, perto da praia, nome do bairro" },
  { nome: "Investimento", exemplo: "Valorização, renda de temporada" },
  { nome: "Escassez", exemplo: "Últimas unidades, tabela nova, lançamento" },
  { nome: "Estilo de vida", exemplo: "Lazer, rotina, mudar para João Pessoa" },
  { nome: "Prova", exemplo: "Construtora, entrega no prazo, unidades vendidas" },
];
