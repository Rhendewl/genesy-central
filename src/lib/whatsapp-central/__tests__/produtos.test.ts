import { describe, expect, it } from "vitest";
import { agendaDoProduto, catalogoDeProdutos, instrucoesDaLinha, linhaDaResposta, normalizarProduto, pendenciasDoProduto } from "../produtos";

const raiox = normalizarProduto({
  nome: "Consultoria Raio-X", o_que_e: "Uma hora de chamada com o Lancaster.", entrega: "Plano de ação.", preco: "R$ 200, no Pix ou no cartão em até 6 vezes.",
  nao_dizer: "que o valor vira crédito", oferecer_a_nao_qualificado: true, agenda_ativa: true,
  horarios: { "1": [10, 18], "6": [9, 16] }, reuniao_minutos: 60,
}, "11111111-1111-4111-8111-111111111111");

describe("produtos da IA", () => {
  it("normaliza e aponta o que falta", () => {
    expect(raiox.horarios["1"]).toEqual([10, 18]);
    expect(raiox.horarios["6"]).toEqual([9, 16]);
    expect(raiox.horarios["0"]).toBeNull();
    expect(pendenciasDoProduto(raiox)).toEqual([]);
    expect(pendenciasDoProduto(normalizarProduto({ nome: "X" }))).toHaveLength(3);
  });

  it("as regras de horário do produto servem ao cálculo de horários livres", () => {
    expect(agendaDoProduto(raiox)).toMatchObject({ ativa: true, reuniao_minutos: 60, titulo: "Consultoria Raio-X" });
  });

  it("o catálogo só lista produto ativo e completo, com o que não dizer", () => {
    const texto = catalogoDeProdutos([raiox, normalizarProduto({ nome: "Incompleto" }), { ...raiox, id: "x", nome: "Desligado", ativo: false }]);
    expect(texto).toContain("## Consultoria Raio-X");
    expect(texto).toContain("Nunca diga nesta linha: que o valor vira crédito");
    expect(texto).not.toContain("Incompleto");
    expect(texto).not.toContain("Desligado");
    expect(catalogoDeProdutos([])).toBe("");
  });

  it("na linha do produto, a qualificação do serviço não vale", () => {
    const texto = instrucoesDaLinha(raiox, [raiox], "ativa");
    expect(texto).toContain("Linha desta conversa: Consultoria Raio-X");
    expect(texto).toContain("NÃO valem nesta linha");
    expect(texto).toContain("aceita_produto");
  });

  it("na linha do serviço, oferece o produto a quem não qualifica", () => {
    expect(instrucoesDaLinha(null, [raiox], "ativa")).toContain("ofereça Consultoria Raio-X");
    expect(instrucoesDaLinha(null, [{ ...raiox, oferecer_a_nao_qualificado: false }], "ativa")).toBe('Campo linha: "servico".');
    expect(instrucoesDaLinha(null, [], "ativa")).toBe("");
  });

  it("entende a linha que o modelo devolve", () => {
    expect(linhaDaResposta("consultoria raio-x", [raiox], null)).toBe(raiox.id);
    expect(linhaDaResposta("Consultoria Raio-X", [raiox], null)).toBe(raiox.id);
    expect(linhaDaResposta("servico", [raiox], raiox.id)).toBeNull();
    expect(linhaDaResposta("Serviço mensal", [raiox], raiox.id)).toBeNull();
    expect(linhaDaResposta("outra coisa", [raiox], raiox.id)).toBe(raiox.id);
    expect(linhaDaResposta(undefined, [raiox], null)).toBeNull();
  });
});
