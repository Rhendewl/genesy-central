"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { Flame, Trophy, ZoomIn, ZoomOut } from "lucide-react";
import { Segmented } from "@/components/ui/FormControls";
import { PESOS_TERMOMETRO, ROTULO_SINAL, termometroBairros, type BairroMercado, type PacoteInteligencia, type SinalTermometro, type Termometro } from "@/lib/inteligencia/agregacao";
import { chaveLugar } from "@/lib/inteligencia/campos-venda";
import { BAIRROS_JP, PONTOS_CABEDELO } from "@/lib/inteligencia/mapa-jp";
import { CHAVE_CABEDELO, CIDADE_DA_CHAVE, MapaMercado, NOMES_MAPA, type ValorMapa } from "./MapaMercado";
import type { RespostaPilar } from "@/lib/inteligencia/respostas";
import { Barra, COR_PILAR, Card, ComoLer, Fonte, GRADIENTE_CALOR, Icone, Porque, Resposta, Selo, Titulo, brl, corCalor, gradiente, nomeTemperatura, num, pct } from "./ui";

const menor = (l: number[]) => (l.length ? Math.min(...l) : null);
const maior = (l: number[]) => (l.length ? Math.max(...l) : null);

export type Camada = "temp" | "var" | "m2" | "vendas" | "genesy";
type Ordem = "temp" | "vendas" | "var" | "m2" | "genesy";

const CAMADAS: Array<{ value: Camada; label: string }> = [
  { value: "temp", label: "Temperatura" }, { value: "var", label: "Valorização" }, { value: "m2", label: "Preço do m²" },
  { value: "vendas", label: "Vendas" }, { value: "genesy", label: "Genesy" },
];

const ORDENS: Array<{ value: Ordem; label: string; explica: string }> = [
  { value: "temp", label: "Calor", explica: "Temperatura de 0 a 100: vendas, lançamentos, preço, valorização e aluguel" },
  { value: "vendas", label: "Vendas", explica: "Média mensal de imóveis novos vendidos nos últimos 6 meses (Creci 360°)" },
  { value: "var", label: "Valorização", explica: "Quanto o preço anunciado subiu em 12 meses (FipeZAP)" },
  { value: "m2", label: "m²", explica: "Preço anunciado do metro quadrado (FipeZAP)" },
  { value: "genesy", label: "Genesy", explica: "Vendas registradas pelos clientes no VGV, 12 meses" },
];

export function AbaOndeVende({ dados, resposta, cidade, selecionado, onSelecionar, zoom, onZoom }: {
  dados: PacoteInteligencia;
  resposta: RespostaPilar;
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
    const termo = termometroBairros(mercado.bairros, new Map(Array.from(genesy.entries()).map(([k, b]) => [k, b.vendas])));
    const temp = new Map(Array.from(termo.entries()).map(([k, v]) => [k, v.t]));
    const vals = mercado.bairros.map((b) => b.valorizacao).filter((v): v is number => v !== null);
    const m2s = mercado.bairros.map((b) => b.m2).filter((v): v is number => v !== null);
    const uni = mercado.bairros.map((b) => b.vendasMedia).filter((v): v is number => v !== null);
    const maxGenesy = Math.max(0, ...Array.from(genesy.values()).map((b) => b.vendas));
    const escala = (v: number | null, lista: number[]) => {
      if (v === null || !lista.length) return null;
      const min = Math.min(...lista), max = Math.max(...lista);
      return max === min ? 50 : ((v - min) / (max - min)) * 100;
    };
    return { porChave, genesy, termo, temp, vals, m2s, uni, maxGenesy, escala };
  }, [mercado.bairros, vgv.porBairro]);

  const medidaDe = (chave: string, c: Camada): ValorMapa => {
    const b = base.porChave.get(chave);
    const g = base.genesy.get(chave);
    if (c === "temp") { const t = base.temp.get(chave) ?? null; return { t, texto: t === null ? "sem dado público" : `${t} / 100` }; }
    if (c === "var") return { t: base.escala(b?.valorizacao ?? null, base.vals), texto: b?.valorizacao != null ? `${pct(b.valorizacao, true)} em 12 meses` : "sem dado" };
    if (c === "m2") return { t: base.escala(b?.m2 ?? null, base.m2s), texto: b?.m2 != null ? `${brl(b.m2)} / m²` : "sem dado" };
    if (c === "vendas") return { t: b?.vendasMedia != null ? (b.vendasMedia / Math.max(1, ...base.uni)) * 100 : null, texto: b?.vendasMedia != null ? `${num(Math.round(b.vendasMedia))} unid./mês em média` : "sem dado de vendas" };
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
    temp: ["Frio", "Quente", "Como ler: quanto mais vermelho, mais aquecido. Nota de 0 a 100 com cinco sinais públicos (vendas, preço, valorização, lançamentos e aluguel); toque num bairro para ver cada um."],
    var: [pct(menor(base.vals), true), pct(maior(base.vals), true), `Como ler: quanto mais vermelho, mais o preço anunciado subiu em 12 meses (FipeZAP). Média da cidade: ${pct(mercado.joaoPessoa.valorizacao?.valor, true)}.`],
    m2: [brl(menor(base.m2s)), brl(maior(base.m2s)), `Como ler: vermelho é o m² mais caro, azul o mais barato (preço anunciado, FipeZAP). Média da cidade: ${brl(mercado.joaoPessoa.m2?.valor)}.`],
    vendas: ["0", `${num(Math.round(Math.max(0, ...base.uni)))}/mês`, "Como ler: quanto mais vermelho, mais imóveis novos vendidos por mês, em média, nos últimos 6 meses (Índice Creci 360°). Só aparecem os bairros que o índice divulga entre os que mais vendem."],
    genesy: ["0", num(base.maxGenesy), "Como ler: onde os clientes da Genesy mais venderam nos últimos 12 meses, pelas vendas registradas no VGV."],
  };

  const pool = [...BAIRROS_JP.map((b) => b.id), ...PONTOS_CABEDELO.map((p) => p.id)].filter((k) => cidade === "todos" || (cidade === "cab") === (CIDADE_DA_CHAVE(k) === "Cabedelo"));
  const ranking = pool.map((k) => ({ k, v: medidaDe(k, ordem) })).filter((x) => x.v.t !== null).sort((a, b) => b.v.t! - a.v.t!).slice(0, 10);

  const corCamada = (t: number | null) => corCalor(t) ?? "var(--muted-foreground)";
  const rotuloCurto = (texto: string) => texto.replace(" em 12 meses", "").replace(" / m²", "").replace(/ em .*$/, "").replace(" no VGV", "").replace(" / 100", "°");

  return (
    <div className="flex flex-col gap-3">
      <Resposta cor={COR_PILAR.onde} pergunta={resposta.pergunta} resposta={resposta.frase} numeros={resposta.numeros} acao={resposta.acao} />

      {/* Mapa e bairro lado a lado, na altura da tela (descontados cabeçalho e abas). */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:h-[clamp(500px,calc(100vh-190px),680px)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <Card className="lg:h-full lg:min-h-0" aria-label="Mapa de João Pessoa e Cabedelo">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-[1_1_220px] items-center gap-2.5">
              <Icone cor={COR_PILAR.onde}><Flame size={15} /></Icone>
              <div className="min-w-0">
                <h2 className="text-sm font-semibold" style={{ color: "var(--text-title)" }}>Mapa de calor</h2>
                <p className="truncate text-[11px]" style={{ color: "var(--muted-foreground)" }}>Toque num bairro · arraste para mover · roda ou pinça para aproximar</p>
              </div>
            </div>
            <Segmented size="sm" aria-label="Camada do mapa" options={CAMADAS} value={camada} onChange={setCamada} />
          </div>
          <div className="relative min-h-[380px] flex-1 overflow-hidden rounded-2xl border lg:min-h-0"
            style={{ borderColor: "var(--border)", background: "radial-gradient(80% 60% at 90% 25%, rgba(37,99,235,.16), transparent 60%), radial-gradient(70% 50% at 10% 90%, rgba(6,182,212,.06), transparent 60%), linear-gradient(90deg, color-mix(in srgb, var(--background) 60%, transparent), rgba(37,99,235,.08))" }}>
            {/* O desenho ocupa o quadro inteiro: ao mover ou aproximar, nada é cortado antes da borda. */}
            <div className="absolute inset-0">
              <MapaMercado className="block h-full w-full" valores={valores} selecionado={selecionado} hover={hover} zoom={zoom} cidade={cidade} rotulos={rotulos} onSelect={onSelecionar} onHover={setHover} />
            </div>

            <div className="pointer-events-none absolute left-2.5 top-2.5 hidden max-w-[46%] rounded-xl border px-3 py-2 backdrop-blur-md sm:block" style={{ borderColor: "var(--glass-border)", background: "var(--bg-modal)" }}>
              <p className="text-[10px] uppercase tracking-[.12em]" style={{ color: "var(--muted-foreground)" }}>{foco.cidade}</p>
              <p className="text-[13px] font-bold leading-tight" style={{ color: "var(--text-title)" }}>{foco.nome}</p>
              <p className="text-[11px]" style={{ color: "var(--text-subtitle)" }}>{foco.texto}</p>
            </div>

            <button type="button" onClick={() => onZoom(!zoom)} aria-label={zoom ? "Ver a cidade inteira" : "Aproximar do bairro"} title={zoom ? "Ver a cidade inteira" : "Aproximar do bairro"}
              className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-lg border backdrop-blur-md transition-colors hover:bg-[var(--hover)]" style={{ borderColor: "var(--glass-border)", background: "var(--bg-modal)", color: "var(--text-title)" }}>
              {zoom ? <ZoomOut size={14} /> : <ZoomIn size={14} />}
            </button>

            <div className="pointer-events-none absolute bottom-2.5 left-2.5 w-[min(200px,55%)] rounded-xl border px-3 py-2 backdrop-blur-md" style={{ borderColor: "var(--glass-border)", background: "var(--bg-modal)" }}>
              <p className="mb-1 text-[11px] font-semibold" style={{ color: "var(--text-title)" }}>{CAMADAS.find((c) => c.value === camada)?.label}</p>
              <div className="h-2 rounded-full" style={{ background: GRADIENTE_CALOR }} />
              <div className="mt-1 flex justify-between text-[10px] tabular-nums" style={{ color: "var(--text-subtitle)" }}><span>{legenda[camada][0]}</span><span>{legenda[camada][1]}</span></div>
              <div className="mt-1 flex items-center gap-1.5 text-[10px]" style={{ color: "var(--muted-foreground)" }}><span className="h-2 w-2 rounded-sm border" style={{ borderColor: "color-mix(in srgb, var(--text-title) 25%, transparent)", background: "color-mix(in srgb, var(--text-title) 7%, transparent)" }} />Sem dado ainda</div>
            </div>
          </div>
          <ComoLer>{legenda[camada][2]}</ComoLer>
        </Card>

        <AnimatePresence mode="wait">
          <motion.div key={selecionado} className="min-h-0 lg:h-full" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
            <PainelBairro chave={selecionado} dados={dados} termo={selecionado === CHAVE_CABEDELO ? null : base.termo.get(selecionado) ?? null}
              comparando={comparar.includes(selecionado)} onComparar={() => setComparar((c) => c.includes(selecionado) ? c.filter((x) => x !== selecionado) : [...c, selecionado].slice(-2))} />
          </motion.div>
        </AnimatePresence>
      </div>

      <Card aria-label="Ranking de bairros">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-[1_1_220px] items-center gap-2.5">
            <Icone cor={COR_PILAR.onde}><Trophy size={15} /></Icone>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold" style={{ color: "var(--text-title)" }}>Ranking dos bairros</h2>
              <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{ORDENS.find((o) => o.value === ordem)?.explica}</p>
            </div>
          </div>
          <Segmented size="sm" aria-label="Ordenar por" value={ordem} onChange={setOrdem} options={ORDENS.map(({ value, label }) => ({ value, label }))} />
        </div>
        {ranking.length ? (
          <ol className="grid gap-x-6 gap-y-0.5 sm:grid-cols-2">
            {ranking.map(({ k, v }, i) => (
              <motion.li key={k} layout transition={{ type: "spring", stiffness: 380, damping: 34 }}>
                <button type="button" onClick={() => onSelecionar(k)} onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)}
                  className="flex w-full items-center gap-2.5 rounded-lg border px-2 py-1.5 text-left transition-colors hover:bg-[var(--hover)]"
                  style={{ borderColor: k === selecionado ? "color-mix(in srgb, var(--text-title) 22%, transparent)" : "transparent", background: k === selecionado ? "color-mix(in srgb, var(--text-title) 4%, transparent)" : undefined }}>
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md text-[10px] font-bold tabular-nums" style={i === 0 ? { background: corCamada(v.t), color: "#000" } : { color: "var(--muted-foreground)", background: "var(--hover)" }}>{i + 1}</span>
                  <span className="w-36 shrink-0 truncate text-[13px] font-medium sm:w-40" style={{ color: "var(--text-title)" }}>{NOMES_MAPA[k] ?? k}</span>
                  <span className="block h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: "var(--hover)" }}><motion.span className="block h-full rounded-full" style={{ background: gradiente(corCamada(v.t)) }} initial={{ width: 0 }} animate={{ width: `${Math.max(4, v.t!)}%` }} transition={{ duration: 0.7, delay: i * 0.03 }} /></span>
                  <span className="w-20 shrink-0 text-right text-[12px] font-semibold tabular-nums" style={{ color: "var(--text-title)" }}>{rotuloCurto(v.texto)}</span>
                </button>
              </motion.li>
            ))}
          </ol>
        ) : <Fonte>Ainda não há dados para ordenar por esse critério.</Fonte>}
      </Card>

      <AnimatePresence>
        {comparar.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            <Card aria-label="Comparação de bairros">
              <Titulo titulo="Comparando bairros" sub={comparar.length < 2 ? "Escolha outro bairro no mapa e toque em Comparar." : "Lado a lado, com a média da cidade como referência."} direita={<button type="button" onClick={() => setComparar([])} className="text-xs" style={{ color: "var(--muted-foreground)" }}>Limpar</button>} />
              <div className="grid gap-3 sm:grid-cols-2">
                {comparar.map((k) => {
                  const b = base.porChave.get(k), g = base.genesy.get(k), t = base.temp.get(k) ?? null;
                  const linhas: Array<[string, string, string | null]> = [
                    ["Preço do m²", brl(b?.m2 ?? null), b?.m2 != null && mercado.joaoPessoa.m2 ? (b.m2 > mercado.joaoPessoa.m2.valor ? "acima da média" : "abaixo da média") : null],
                    ["Valorização 12 meses", pct(b?.valorizacao ?? null, true), b?.valorizacao != null && mercado.joaoPessoa.valorizacao ? (b.valorizacao > mercado.joaoPessoa.valorizacao.valor ? "acima da média" : "abaixo da média") : null],
                    ["Vendas do mercado", b?.unidades != null ? `${b.unidades} unid.` : "—", b?.periodoVendas ?? null],
                    ["Vendas Genesy", g ? `${g.vendas}` : "—", g ? brl(g.vgv) : null],
                  ];
                  return (
                    <Card key={k} destaque={corCalor(t) ?? undefined} className="gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-base font-bold" style={{ color: "var(--text-title)" }}>{NOMES_MAPA[k] ?? k}</span>
                        <Selo cor={corCalor(t) ?? undefined}>{nomeTemperatura(t)}</Selo>
                      </div>
                      <dl className="grid grid-cols-2 gap-2">
                        {linhas.map(([r, v, n]) => (
                          <div key={r} className="rounded-xl border p-2.5" style={{ borderColor: "var(--border)" }}>
                            <dt className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{r}</dt>
                            <dd className="text-sm font-semibold tabular-nums" style={{ color: "var(--text-title)" }}>{v}</dd>
                            {n && <dd className="text-[10px]" style={{ color: "var(--muted-foreground)" }}>{n}</dd>}
                          </div>
                        ))}
                      </dl>
                    </Card>
                  );
                })}
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Fonte>Fontes: {mercado.fontes.map((f, i) => <span key={f.rotulo}>{i > 0 && " · "}{f.url ? <a href={f.url} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">{f.rotulo}</a> : f.rotulo} ({f.periodos.join(", ")})</span>)}. Contornos de João Pessoa: Prefeitura; Cabedelo: limite do IBGE, bairros por ponto.</Fonte>
    </div>
  );
}

/** O que cada sinal mostra para o bairro, em texto curto. */
function textoDoSinal(k: SinalTermometro, b: BairroMercado, dados: PacoteInteligencia): string {
  const jp = dados.mercado.joaoPessoa;
  if (k === "vendas") return `${num(Math.round(b.vendasMedia ?? 0))} unid./mês · entre os que mais vendem em ${b.mesesComVendas} de ${b.mesesReportados} meses`;
  if (k === "lancamentos") return `${num(b.lancamentos)} unidades lançadas em ${b.periodoLancamentos}`;
  if (k === "preco") return `${brl(b.m2)}/m² · média ${brl(jp.m2?.valor)}`;
  if (k === "valorizacao") return `${pct(b.valorizacao, true)} · média ${pct(jp.valorizacao?.valor, true)}`;
  return `${brl(b.aluguel, 2)}/m² · média ${brl(jp.aluguel?.valor, 2)}`;
}

const NOME_FORTE: Record<SinalTermometro, string> = { vendas: "vende muito", lancamentos: "recebe muitos lançamentos", preco: "tem m² entre os mais caros", valorizacao: "valoriza acima dos outros", aluguel: "tem aluguel alto (demanda de quem mora e de quem investe)" };
const NOME_FRACO: Record<SinalTermometro, string> = { vendas: "vende pouco entre os que aparecem no ranking", lancamentos: "recebe poucos lançamentos", preco: "tem m² mais barato", valorizacao: "valorizou menos que os outros bairros medidos", aluguel: "tem aluguel mais baixo" };

function PainelBairro({ chave, dados, termo, comparando, onComparar }: { chave: string; dados: PacoteInteligencia; termo: Termometro | null; comparando: boolean; onComparar: () => void }) {
  const { mercado, vgv } = dados;
  const b = mercado.bairros.find((x) => x.chave === chave);
  const g = vgv.porBairro.find((x) => chaveLugar(x.rotulo) === chave);
  const cidade = CIDADE_DA_CHAVE(chave);
  const ehCabedelo = chave === CHAVE_CABEDELO;
  const temperatura = termo?.t ?? null;

  const sinais = (Object.keys(PESOS_TERMOMETRO) as SinalTermometro[]).filter((k) => termo?.sinais[k] != null);
  const fortes = sinais.filter((k) => termo!.sinais[k]! >= 70);
  const fracos = sinais.filter((k) => termo!.sinais[k]! <= 30);
  const porques: string[] = [];
  if (termo && b) {
    if (fortes.length) porques.push(`${b.nome} ${fortes.map((k) => NOME_FORTE[k]).join(", ").replace(/, ([^,]*)$/, " e $1")}.`);
    if (fracos.length) porques.push(`Pesa contra: ${fracos.map((k) => NOME_FRACO[k]).join(", ").replace(/, ([^,]*)$/, " e $1")}.`);
    if (b.valorizacao != null && b.m2 != null && (mercado.joaoPessoa.m2?.valor ?? Infinity) < b.m2 && termo.sinais.valorizacao != null && termo.sinais.valorizacao <= 30) porques.push("Bairro de m² alto valoriza mais devagar em percentual: a base já é cara. A procura aparece em preço, aluguel e lançamentos.");
    if (termo.cobertura < 0.5) porques.push(`Poucos dados públicos deste bairro (${sinais.length} de 5 sinais): a nota fica perto do meio até haver mais números.`);
  }
  if (g) porques.push(`Os clientes da Genesy registraram ${g.vendas} venda${g.vendas === 1 ? "" : "s"} aqui (${brl(g.vgv)})${g.m2Medio ? `, com m² real médio de ${brl(g.m2Medio)}` : ""}${termo?.bonusGenesy ? `: +${termo.bonusGenesy} pontos na nota` : ""}.`);
  if (ehCabedelo && mercado.cabedelo.unidades) porques.push(`${mercado.cabedelo.unidades.valor} unidades novas em ${mercado.cabedelo.unidades.periodo}, VGV de ${brl((mercado.cabedelo.vgv?.valor ?? 0) * 1e6)}. Intermares lidera; Camboinha, Ponta de Campina, Poço e Jacaré vêm depois.`);
  if (!b && !g && !ehCabedelo) porques.push("Sem número público deste bairro ainda. As vendas registradas no VGV vão mostrar preço e velocidade reais aqui.");

  const acao = temperatura == null ? "Usar as vendas do VGV para medir preço e velocidade aqui antes de aumentar a verba."
    : temperatura >= 80 ? "Priorizar verba aqui: o bairro vende e valoriza. Testar gancho de valorização e de última chance de preço."
    : temperatura >= 60 && termo?.sinais.preco != null && termo.sinais.preco >= 70 ? "Público de renda alta: anunciar endereço, vista e produto; a valorização pesa menos que a localização na decisão."
    : temperatura >= 60 ? "Manter presença e comparar o custo por lead com os bairros vizinhos."
    : temperatura >= 40 ? "Anunciar com foco em preço e condição de pagamento."
    : "Evitar gancho de valorização; falar de preço de entrada e moradia.";
  const corT = corCalor(temperatura) ?? "var(--glass-border)";

  return (
    <Card as="aside" aria-label="Bairro selecionado" destaque={corCalor(temperatura) ?? undefined} className="lg:h-full lg:overflow-y-auto">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[10px] uppercase tracking-[.14em]" style={{ color: "var(--muted-foreground)" }}>{cidade}</span>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold leading-tight" style={{ color: "var(--text-title)" }}>{NOMES_MAPA[chave] ?? chave}</h2>
            <span className="rounded-full border px-2 py-0.5 text-[11px] font-medium" style={{ borderColor: corT, background: corCalor(temperatura, 0.16) ?? "transparent", color: "var(--text-title)" }}>{nomeTemperatura(temperatura)}{temperatura != null && ` · ${temperatura}/100`}</span>
          </div>
        </div>
        {!ehCabedelo && (
          <button type="button" aria-pressed={comparando} onClick={onComparar} className="min-h-8 shrink-0 rounded-lg border px-2.5 text-[11px] font-medium transition-colors" style={{ borderColor: comparando ? "var(--choice-active-border)" : "var(--border)", background: comparando ? "var(--choice-active-bg)" : "transparent", color: "var(--text-title)" }}>
            {comparando ? "Na comparação" : "+ Comparar"}
          </button>
        )}
      </div>
      {termo && b && sinais.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[12px] font-semibold" style={{ color: "var(--text-title)" }}>Os sinais da nota</h3>
            <span className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{sinais.length} de 5 com dado</span>
          </div>
          {(Object.keys(PESOS_TERMOMETRO) as SinalTermometro[]).map((k, i) => {
            const v = termo.sinais[k];
            return (
              <div key={k} className="flex flex-col gap-1" style={{ opacity: v == null ? 0.45 : 1 }}>
                <div className="flex items-baseline gap-2 text-[12px]">
                  <span className="shrink-0" style={{ color: "var(--text-subtitle)" }}>{ROTULO_SINAL[k]} <span style={{ color: "var(--muted-foreground)" }}>· {Math.round(PESOS_TERMOMETRO[k] * 100)}%</span></span>
                  <span className="min-w-0 flex-1 truncate text-right text-[11px]" title={v != null ? textoDoSinal(k, b, dados) : undefined} style={{ color: "var(--muted-foreground)" }}>{v != null ? textoDoSinal(k, b, dados) : ""}</span>
                  <span className="w-14 shrink-0 text-right font-semibold tabular-nums" style={{ color: "var(--text-title)" }}>{v == null ? "sem dado" : `${v}/100`}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full" style={{ background: "var(--hover)" }}>
                  {v != null && <motion.div className="h-full rounded-full" style={{ background: gradiente(corCalor(v) ?? "#27a3ff") }} initial={{ width: 0 }} animate={{ width: `${Math.max(3, v)}%` }} transition={{ duration: 0.7, delay: i * 0.05 }} />}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {g && <Barra rotulo="Vendas dos clientes Genesy (12 meses)" valor={`${g.vendas} · ${brl(g.vgv)}`} largura={Math.min(100, g.pct * 2)} cor="#b0b8c1" nota={g.m2Medio ? `m² real médio: ${brl(g.m2Medio)}` : undefined} />}
      <div className="flex flex-col gap-1.5">
        <h3 className="text-[12px] font-semibold" style={{ color: "var(--text-title)" }}>Por que está assim</h3>
        <ul className="flex flex-col gap-1">
          {porques.map((p) => <li key={p} className="flex gap-2 text-[12px] leading-relaxed" style={{ color: "var(--text-subtitle)" }}><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[var(--accent-blue)]" />{p}</li>)}
        </ul>
      </div>
      <Porque titulo="O que fazer" cor={temperatura != null && temperatura >= 60 ? "#f97316" : "#27a3ff"}>{acao}</Porque>
    </Card>
  );
}
