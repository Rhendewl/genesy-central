"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { Segmented } from "@/components/ui/FormControls";
import { temperaturaBairros, type PacoteInteligencia } from "@/lib/inteligencia/agregacao";
import { chaveLugar } from "@/lib/inteligencia/campos-venda";
import { BAIRROS_JP, PONTOS_CABEDELO } from "@/lib/inteligencia/mapa-jp";
import { CHAVE_CABEDELO, CIDADE_DA_CHAVE, MapaMercado, NOMES_MAPA, type ValorMapa } from "./MapaMercado";
import { Barra, Card, Fonte, GRADIENTE_CALOR, Porque, Titulo, brl, corCalor, nomeTemperatura, num, pct } from "./ui";

const menor = (l: number[]) => (l.length ? Math.min(...l) : null);
const maior = (l: number[]) => (l.length ? Math.max(...l) : null);

export type Camada = "temp" | "var" | "m2" | "vendas" | "genesy";
type Ordem = "temp" | "vendas" | "var" | "m2" | "genesy";

const CAMADAS: Array<{ value: Camada; label: string }> = [
  { value: "temp", label: "Temperatura" }, { value: "var", label: "Valorização" }, { value: "m2", label: "Preço do m²" },
  { value: "vendas", label: "Vendas do mercado" }, { value: "genesy", label: "Nossas vendas" },
];

export function AbaOndeVende({ dados, cidade, selecionado, onSelecionar, zoom, onZoom }: {
  dados: PacoteInteligencia;
  cidade: "todos" | "jp" | "cab";
  selecionado: string;
  onSelecionar: (chave: string) => void;
  zoom: boolean;
  onZoom: (zoom: boolean) => void;
}) {
  const [camada, setCamada] = useState<Camada>("temp");
  const [hover, setHover] = useState<string | null>(null);
  const [comparar, setComparar] = useState<string[]>([]);
  const [ordem, setOrdem] = useState<Ordem>("temp");
  const { mercado, vgv } = dados;

  const base = useMemo(() => {
    const porChave = new Map(mercado.bairros.map((b) => [b.chave, b]));
    const genesy = new Map(vgv.porBairro.map((b) => [chaveLugar(b.rotulo), b]));
    const temp = temperaturaBairros(mercado.bairros, new Map(Array.from(genesy.entries()).map(([k, b]) => [k, b.vendas])));
    const vals = mercado.bairros.map((b) => b.valorizacao).filter((v): v is number => v !== null);
    const m2s = mercado.bairros.map((b) => b.m2).filter((v): v is number => v !== null);
    const uni = mercado.bairros.map((b) => b.unidades).filter((v): v is number => v !== null);
    const maxGenesy = Math.max(0, ...Array.from(genesy.values()).map((b) => b.vendas));
    const escala = (v: number | null, lista: number[]) => {
      if (v === null || !lista.length) return null;
      const min = Math.min(...lista), max = Math.max(...lista);
      return max === min ? 50 : ((v - min) / (max - min)) * 100;
    };
    return { porChave, genesy, temp, vals, m2s, uni, maxGenesy, escala };
  }, [mercado.bairros, vgv.porBairro]);

  const medidaDe = (chave: string, c: Camada): ValorMapa => {
    const b = base.porChave.get(chave);
    const g = base.genesy.get(chave);
    if (c === "temp") { const t = base.temp.get(chave) ?? null; return { t, texto: t === null ? "sem dado de preço" : `${t} / 100` }; }
    if (c === "var") return { t: base.escala(b?.valorizacao ?? null, base.vals), texto: b?.valorizacao != null ? `${pct(b.valorizacao, true)} em 12 meses` : "sem dado" };
    if (c === "m2") return { t: base.escala(b?.m2 ?? null, base.m2s), texto: b?.m2 != null ? `${brl(b.m2)} / m²` : "sem dado" };
    if (c === "vendas") return { t: b?.unidades != null ? (b.unidades / Math.max(1, ...base.uni)) * 100 : null, texto: b?.unidades != null ? `${b.unidades} unidades em ${b.periodoVendas}` : "sem dado de vendas" };
    return { t: g ? (g.vendas / Math.max(1, base.maxGenesy)) * 100 : null, texto: g ? `${g.vendas} venda${g.vendas === 1 ? "" : "s"} no VGV` : "nenhuma venda registrada" };
  };

  const valores = useMemo(() => {
    const out = new Map<string, ValorMapa>();
    for (const b of BAIRROS_JP) out.set(b.id, medidaDe(b.id, camada));
    for (const p of PONTOS_CABEDELO) out.set(p.id, medidaDe(p.id, camada));
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base, camada]);

  const comDado = mercado.bairros.map((b) => b.chave).filter((k) => BAIRROS_JP.some((b) => b.id === k));
  const rotulos = zoom ? comDado : comDado.filter((k) => ["altiplano-cabo-branco", "cabo-branco", "manaira", "torre", "jardim-cidade-universitaria", "bessa"].includes(k));

  const chaveFoco = hover ?? selecionado;
  const foco = chaveFoco === CHAVE_CABEDELO
    ? { nome: "Cabedelo", cidade: "Cabedelo", texto: mercado.cabedelo.unidades ? `${mercado.cabedelo.unidades.valor} unidades novas · ${brl((mercado.cabedelo.vgv?.valor ?? 0) * 1e6)} em ${mercado.cabedelo.unidades.periodo}` : "sem dado" }
    : { nome: NOMES_MAPA[chaveFoco] ?? chaveFoco, cidade: CIDADE_DA_CHAVE(chaveFoco), texto: valores.get(chaveFoco)?.texto ?? "sem dado" };

  const legenda: Record<Camada, [string, string, string]> = {
    temp: ["Frio", "Quente", "Valorização em 12 meses (percentil), bônus para os 3 bairros que mais vendem e para onde os clientes da Genesy vendem."],
    var: [pct(menor(base.vals), true), pct(maior(base.vals), true), `FipeZAP. Média da cidade: ${pct(mercado.joaoPessoa.valorizacao?.valor, true)}.`],
    m2: [brl(menor(base.m2s)), brl(maior(base.m2s)), `Preço anunciado, FipeZAP. Média da cidade: ${brl(mercado.joaoPessoa.m2?.valor)}.`],
    vendas: ["0", num(Math.max(0, ...base.uni)), "Imóveis novos vendidos, Índice Creci 360°. Só os bairros que o índice divulga."],
    genesy: ["0", num(base.maxGenesy), "Vendas registradas no VGV pelos clientes da Genesy, últimos 12 meses."],
  };

  const pool = [...BAIRROS_JP.map((b) => b.id), ...PONTOS_CABEDELO.map((p) => p.id)].filter((k) => cidade === "todos" || (cidade === "cab") === (CIDADE_DA_CHAVE(k) === "Cabedelo"));
  const ranking = pool.map((k) => ({ k, v: medidaDe(k, ordem) })).filter((x) => x.v.t !== null).sort((a, b) => b.v.t! - a.v.t!).slice(0, 8);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start gap-4">
        <Card className="min-w-0 flex-[1_1_560px] xl:max-w-[640px]" aria-label="Mapa de João Pessoa e Cabedelo">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented size="sm" aria-label="Camada do mapa" options={CAMADAS} value={camada} onChange={setCamada} />
            <button type="button" onClick={() => onZoom(!zoom)} className="min-h-9 rounded-xl border px-3 text-[11px] font-medium transition-colors hover:bg-[var(--hover)]" style={{ borderColor: "var(--border)", color: "var(--text-title)" }}>
              {zoom ? "Ver a cidade inteira" : "Aproximar do bairro"}
            </button>
          </div>
          <div className="relative overflow-hidden rounded-xl border" style={{ borderColor: "var(--border)", background: "radial-gradient(circle at 85% 30%, rgba(39,163,255,.10), transparent 55%), linear-gradient(90deg, rgba(39,163,255,.02), rgba(39,163,255,.08))" }}>
            <MapaMercado valores={valores} selecionado={selecionado} hover={hover} zoom={zoom} cidade={cidade} rotulos={rotulos} onSelect={onSelecionar} onHover={setHover} />
            <div className="pointer-events-none absolute left-3 top-3 w-[min(240px,60%)] rounded-xl border p-3 backdrop-blur-md" style={{ borderColor: "var(--glass-border)", background: "var(--bg-modal)" }}>
              <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{foco.cidade}</p>
              <p className="text-sm font-bold" style={{ color: "var(--text-title)" }}>{foco.nome}</p>
              <p className="text-xs" style={{ color: "var(--text-subtitle)" }}>{foco.texto}</p>
              <p className="mt-0.5 text-[10px]" style={{ color: "var(--muted-foreground)" }}>{hover ? "Clique para ver o porquê" : "Selecionado"}</p>
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-[11px]" style={{ color: "var(--muted-foreground)" }}><span>{legenda[camada][0]}</span><span className="font-medium" style={{ color: "var(--text-title)" }}>{CAMADAS.find((c) => c.value === camada)?.label}</span><span>{legenda[camada][1]}</span></div>
            <div className="h-2 rounded-full" style={{ background: GRADIENTE_CALOR }} />
            <Fonte>{legenda[camada][2]} Cinza: sem dado ainda. Contornos de João Pessoa: Prefeitura; Cabedelo: limite do IBGE, bairros por ponto.</Fonte>
          </div>
        </Card>

        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-4">
          <AnimatePresence mode="wait">
            <motion.div key={selecionado} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
              <PainelBairro chave={selecionado} dados={dados} temperatura={selecionado === CHAVE_CABEDELO ? null : base.temp.get(selecionado) ?? null}
                comparando={comparar.includes(selecionado)} onComparar={() => setComparar((c) => c.includes(selecionado) ? c.filter((x) => x !== selecionado) : [...c, selecionado].slice(-2))} />
            </motion.div>
          </AnimatePresence>

          <AnimatePresence>
            {comparar.length > 0 && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                <Card aria-label="Comparação de bairros">
                  <Titulo titulo="Comparando" direita={<button type="button" onClick={() => setComparar([])} className="text-xs" style={{ color: "var(--muted-foreground)" }}>Limpar</button>} />
                  <div className="grid grid-cols-2 gap-2">
                    {comparar.map((k) => {
                      const b = base.porChave.get(k), g = base.genesy.get(k), t = base.temp.get(k) ?? null;
                      return (
                        <div key={k} className="flex flex-col gap-1 rounded-xl border p-3 text-xs" style={{ borderColor: "var(--border)", color: "var(--text-subtitle)" }}>
                          <span className="text-sm font-bold" style={{ color: "var(--text-title)" }}>{NOMES_MAPA[k] ?? k}</span>
                          <span>m² {brl(b?.m2 ?? null)}</span><span>12 meses {pct(b?.valorizacao ?? null, true)}</span>
                          <span>Mercado {b?.unidades != null ? `${b.unidades} unid.` : "—"}</span><span>Genesy {g ? `${g.vendas} vendas` : "—"}</span>
                          <span className="mt-1 self-start rounded-full border px-2 py-0.5 text-[11px] font-medium" style={{ borderColor: corCalor(t) ?? "var(--border)", color: "var(--text-title)" }}>{nomeTemperatura(t)}</span>
                        </div>
                      );
                    })}
                  </div>
                  {comparar.length < 2 && <Fonte>Escolha outro bairro no mapa e toque em Comparar.</Fonte>}
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          <Card aria-label="Ranking de bairros">
            <Titulo titulo="Ranking" direita={<Segmented size="sm" aria-label="Ordenar por" value={ordem} onChange={setOrdem} options={[{ value: "temp", label: "Calor" }, { value: "vendas", label: "Vendas" }, { value: "var", label: "Valorização" }, { value: "m2", label: "m²" }, { value: "genesy", label: "Genesy" }]} />} />
            {ranking.length ? (
              <ol className="flex flex-col gap-1">
                {ranking.map(({ k, v }, i) => (
                  <motion.li key={k} layout transition={{ type: "spring", stiffness: 380, damping: 34 }}>
                    <button type="button" onClick={() => onSelecionar(k)} onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)}
                      className="flex min-h-12 w-full items-center gap-3 rounded-xl border px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--hover)]"
                      style={{ borderColor: k === selecionado ? "var(--glass-border)" : "transparent" }}>
                      <span className="w-4 text-[11px] tabular-nums" style={{ color: "var(--muted-foreground)" }}>{i + 1}</span>
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="flex justify-between gap-2 text-[13px]"><span className="truncate font-medium" style={{ color: "var(--text-title)" }}>{NOMES_MAPA[k] ?? k}</span><span className="shrink-0 font-semibold tabular-nums" style={{ color: "var(--text-title)" }}>{v.texto.replace(" em 12 meses", "").replace(" / m²", "").replace(/ em .*$/, "").replace(" no VGV", "")}</span></span>
                        <span className="block h-1.5 overflow-hidden rounded-full" style={{ background: "var(--hover)" }}><motion.span className="block h-full rounded-full" style={{ background: corCalor(v.t) ?? "var(--muted-foreground)" }} initial={{ width: 0 }} animate={{ width: `${Math.max(4, v.t!)}%` }} transition={{ duration: 0.7 }} /></span>
                      </span>
                    </button>
                  </motion.li>
                ))}
              </ol>
            ) : <Fonte>Ainda não há dados para ordenar por esse critério.</Fonte>}
          </Card>
        </div>
      </div>
      <Fonte>Fontes: {mercado.fontes.map((f, i) => <span key={f.rotulo}>{i > 0 && " · "}{f.url ? <a href={f.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">{f.rotulo}</a> : f.rotulo} ({f.periodos.join(", ")})</span>)}</Fonte>
    </div>
  );
}

function PainelBairro({ chave, dados, temperatura, comparando, onComparar }: { chave: string; dados: PacoteInteligencia; temperatura: number | null; comparando: boolean; onComparar: () => void }) {
  const { mercado, vgv } = dados;
  const b = mercado.bairros.find((x) => x.chave === chave);
  const g = vgv.porBairro.find((x) => chaveLugar(x.rotulo) === chave);
  const cidade = CIDADE_DA_CHAVE(chave);
  const mediaM2 = mercado.joaoPessoa.m2?.valor ?? null;
  const mediaV = mercado.joaoPessoa.valorizacao?.valor ?? null;
  const totalCidade = cidade === "Cabedelo" ? mercado.cabedelo.unidades?.valor : mercado.joaoPessoa.unidades?.valor;
  const ehCabedelo = chave === CHAVE_CABEDELO;
  const maxM2 = Math.max(1, ...mercado.bairros.map((x) => x.m2 ?? 0));
  const maxV = Math.max(1, ...mercado.bairros.map((x) => x.valorizacao ?? 0));
  const maxU = Math.max(1, ...mercado.bairros.map((x) => x.unidades ?? 0));

  const porques: string[] = [];
  if (b?.valorizacao != null && mediaV != null) porques.push(`Valorizou ${pct(b.valorizacao, true)} em 12 meses, ${b.valorizacao > mediaV ? "acima" : "abaixo"} da média da cidade.`);
  if (b?.m2 != null && mediaM2 != null) porques.push(b.m2 < mediaM2 ? "O m² está abaixo da média: entrada mais barata, atrai primeiro imóvel e investidor com pouco capital." : "O m² está acima da média: público de renda mais alta e imóveis maiores.");
  if (b?.unidades != null) porques.push(`${b.unidades} unidades novas vendidas em ${b.periodoVendas}${totalCidade ? `, ${Math.round((b.unidades / totalCidade) * 100)}% de ${cidade}` : ""}.`);
  if (g) porques.push(`Os clientes da Genesy registraram ${g.vendas} venda${g.vendas === 1 ? "" : "s"} aqui (${brl(g.vgv)})${g.m2Medio ? `, com m² real médio de ${brl(g.m2Medio)}` : ""}.`);
  if (ehCabedelo && mercado.cabedelo.unidades) porques.push(`${mercado.cabedelo.unidades.valor} unidades novas em ${mercado.cabedelo.unidades.periodo}, VGV de ${brl((mercado.cabedelo.vgv?.valor ?? 0) * 1e6)}. Intermares, Poço e Jacaré lideram.`);
  if (!b && !g && !ehCabedelo) porques.push("Sem número público deste bairro ainda. As vendas registradas no VGV vão mostrar preço e velocidade reais aqui.");

  const acao = temperatura == null ? "Usar as vendas do VGV para medir preço e velocidade aqui antes de aumentar a verba."
    : temperatura >= 80 ? "Priorizar verba aqui. Testar gancho de valorização e de última chance de preço."
    : temperatura >= 60 ? "Manter presença e comparar o custo por lead com os bairros vizinhos."
    : temperatura >= 40 ? "Anunciar com foco em preço e condição de pagamento."
    : "Evitar gancho de valorização; falar de preço de entrada e moradia.";
  const corT = corCalor(temperatura) ?? "var(--glass-border)";

  return (
    <Card as="aside" aria-label="Bairro selecionado">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-[10px] uppercase tracking-[.14em]" style={{ color: "var(--muted-foreground)" }}>{cidade}</span>
          <h2 className="text-xl font-semibold" style={{ color: "var(--text-title)" }}>{NOMES_MAPA[chave] ?? chave}</h2>
          <span className="self-start rounded-full border px-2.5 py-1 text-xs font-medium" style={{ borderColor: corT, background: corCalor(temperatura, 0.16) ?? "transparent", color: "var(--text-title)" }}>{nomeTemperatura(temperatura)}{temperatura != null && ` · ${temperatura}/100`}</span>
        </div>
        {!ehCabedelo && (
          <button type="button" aria-pressed={comparando} onClick={onComparar} className="min-h-9 shrink-0 rounded-xl border px-3 text-[11px] font-medium transition-colors" style={{ borderColor: comparando ? "var(--choice-active-border)" : "var(--border)", background: comparando ? "var(--choice-active-bg)" : "transparent", color: "var(--text-title)" }}>
            {comparando ? "Na comparação" : "+ Comparar"}
          </button>
        )}
      </div>
      <div className="flex flex-col gap-3">
        {b?.m2 != null && <Barra rotulo="Preço anunciado do m²" valor={brl(b.m2)} largura={(b.m2 / maxM2) * 100} cor={mediaM2 && b.m2 > mediaM2 ? "#fe7b4a" : "#27a3ff"} nota={`Média da cidade: ${brl(mediaM2)}`} />}
        {b?.valorizacao != null && <Barra rotulo="Valorização em 12 meses" valor={pct(b.valorizacao, true)} largura={(b.valorizacao / maxV) * 100} cor={mediaV && b.valorizacao > mediaV ? "#ef4444" : "#27f2e6"} nota={`Média da cidade: ${pct(mediaV, true)}`} delay={0.05} />}
        {b?.unidades != null && <Barra rotulo={`Vendas de imóveis novos (${b.periodoVendas})`} valor={`${b.unidades} unid.`} largura={(b.unidades / maxU) * 100} cor="#a3e635" delay={0.1} />}
        {g && <Barra rotulo="Vendas dos clientes Genesy (12 meses)" valor={`${g.vendas} · ${brl(g.vgv)}`} largura={Math.min(100, g.pct * 2)} cor="#b0b8c1" nota={g.m2Medio ? `m² real médio: ${brl(g.m2Medio)}` : undefined} delay={0.15} />}
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="text-[13px] font-semibold" style={{ color: "var(--text-title)" }}>Por que está assim</h3>
        <ul className="flex flex-col gap-1.5">
          {porques.map((p) => <li key={p} className="flex gap-2.5 text-[13px] leading-relaxed" style={{ color: "var(--text-subtitle)" }}><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-blue)]" />{p}</li>)}
        </ul>
      </div>
      <Porque titulo="O que fazer">{acao}</Porque>
    </Card>
  );
}
