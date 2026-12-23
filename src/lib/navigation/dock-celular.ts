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

/** Contorno das duas metades da barra, com o recorte redondo em volta do botão central. */
export function contornoDoDock(largura: number, altura: number, raioRecorte: number, canto = 7): string {
  const r = altura / 2, c = largura / 2, R = raioRecorte, f = canto, h = altura;
  const dx = Math.sqrt((R + f) ** 2 - (h / 2 - f) ** 2);
  const tx = dx * (1 - f / (R + f)), ty = f + ((h / 2 - f) * f) / (R + f);
  const n = (v: number) => Math.round(v * 100) / 100;
  return [1, -1].map(s => {
    const a = s === 1 ? 1 : 0, b = 1 - a, ponta = s === 1 ? 0 : largura, x = (v: number) => n(c - s * v);
    return `M${n(ponta + s * r)},0 H${x(dx)} A${f},${f} 0 0 ${a} ${x(tx)},${n(ty)} A${R},${R} 0 0 ${b} ${x(tx)},${n(h - ty)} A${f},${f} 0 0 ${a} ${x(dx)},${h} H${n(ponta + s * r)} A${r},${r} 0 0 ${a} ${n(ponta + s * r)},0 Z`;
  }).join(" ");
}
