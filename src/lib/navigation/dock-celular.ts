import type { NavArea } from "./areas";

/**
 * Áreas de cada lado do botão central do dock do celular. Configurações fica na foto
 * do perfil (Início) e só entra no dock para completar o par quando sobra um lugar.
 */
export function ladosDoDock(areas: NavArea[]): [NavArea[], NavArea[]] {
  const principais = areas.filter(a => a.id !== "config");
  const config = areas.find(a => a.id === "config");
  if (principais.length % 2 === 1 && config) principais.push(config);
  const meio = Math.ceil(principais.length / 2);
  return [principais.slice(0, meio), principais.slice(meio)];
}
