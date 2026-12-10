// Listas de bairros para sugestão nos formulários de venda (texto livre continua aceito).
export const BAIRROS_JOAO_PESSOA = ["Aeroclube", "Altiplano Cabo Branco", "Alto do Céu", "Alto do Mateus", "Anatólia", "Bairro das Indústrias", "Bairro dos Estados", "Bairro dos Ipês", "Bancários", "Barra de Gramame", "Bessa", "Brisamar", "Cabo Branco", "Castelo Branco", "Centro", "Cidade dos Colibris", "Costa do Sol", "Costa e Silva", "Cristo Redentor", "Cruz das Armas", "Cuiá", "Distrito Industrial", "Ernani Sátiro", "Ernesto Geisel", "Expedicionários", "Funcionários", "Gramame", "Grotão", "Ilha do Bispo", "Jaguaribe", "Jardim Cidade Universitária", "Jardim Oceania", "Jardim São Paulo", "Jardim Veneza", "José Américo", "João Agripino", "João Paulo II", "Manaíra", "Mandacaru", "Mangabeira", "Miramar", "Mumbaba", "Mussuré", "Muçumagro", "Oitizeiro", "Padre Zé", "Paratibe", "Pedro Gondim", "Penha", "Planalto da Boa Esperança", "Ponta do Seixas", "Portal do Sol", "Róger", "São José", "Tambauzinho", "Tambaú", "Tambiá", "Torre", "Treze de Maio", "Trincheiras", "Valentina", "Varadouro", "Varjão", "Água Fria"];
export const BAIRROS_CABEDELO = ["Areia Dourada", "Camboinha", "Centro", "Formosa", "Intermares", "Jacaré", "Ponta de Campina", "Poço", "Recanto do Poço", "Renascer"];

export function bairrosDaCidade(cidade: string | null | undefined) {
  if (cidade === "Cabedelo") return BAIRROS_CABEDELO;
  if (cidade === "João Pessoa") return BAIRROS_JOAO_PESSOA;
  return [...BAIRROS_JOAO_PESSOA, ...BAIRROS_CABEDELO];
}
