"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { Segmented } from "@/components/ui/FormControls";
import type { Contagem, PacoteInteligencia } from "@/lib/inteligencia/agregacao";
import { PORQUE_PARTICIPACAO, PORQUE_TIPOLOGIA, ROTULO_PARTICIPACAO } from "@/lib/inteligencia/perfis";
import type { RespostaPilar } from "@/lib/inteligencia/respostas";
import { Barra, COR_PILAR, Card, ComoLer, Fonte, Icone, Kpi, Porque, Resposta, Titulo, Vazio, brl, num, pct } from "./ui";
import { LineChart, PieChart } from "lucide-react";
import { useContagem } from "./useContagem";

export function AbaOQueVende({ dados, resposta }: { dados: PacoteInteligencia; resposta: RespostaPilar }) {
  const [fonte, setFonte] = useState<"mercado" | "clientes">("mercado");
  const { mercado, vgv } = dados;
  const jp = mercado.joaoPessoa;
  const unidades = useContagem(jp.unidades?.valor ?? 0);
  const vgvMi = useContagem(jp.vgv?.valor ?? 0);
  const ticket = jp.unidades && jp.vgv ? (jp.vgv.valor * 1e6) / jp.unidades.valor : null;
  const ticketAnimado = useContagem(ticket ?? 0);
  const faixa = mercado.participacoes.find((p) => p.metrica === "participacao_faixa_preco");

  return (
    <div className="flex flex-col gap-4">
      <Resposta cor={COR_PILAR.oque} pergunta={resposta.pergunta} resposta={resposta.frase} numeros={resposta.numeros} acao={resposta.acao} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold" style={{ color: "var(--text-title)" }}>{fonte === "mercado" ? "O mercado inteiro" : "Só as vendas dos clientes Genesy"}</p>
          <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>{fonte === "mercado" ? `João Pessoa, imóveis novos · ${jp.unidades?.periodo ?? "último mês divulgado"}` : "Vendas registradas no VGV · últimos 12 meses"}</p>
        </div>
        <Segmented size="sm" aria-label="Fonte dos dados" value={fonte} onChange={setFonte} options={[{ value: "mercado", label: "Mercado (Creci)" }, { value: "clientes", label: "Clientes Genesy (VGV)" }]} />
      </div>

      <AnimatePresence mode="wait">
        {fonte === "mercado" ? (
          <motion.div key="mercado" className="flex flex-col gap-4" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi rotulo="Unidades novas vendidas" valor={jp.unidades ? num(Math.round(unidades)) : "—"} nota={jp.unidades ? `em ${jp.unidades.periodo}, João Pessoa` : undefined} />
              <Kpi rotulo="VGV do mês" valor={jp.vgv ? `R$ ${vgvMi.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : "—"} nota="Soma do valor dos imóveis vendidos" />
              <Kpi rotulo="Ticket médio" valor={ticket ? brl(ticketAnimado) : "—"} nota="Preço médio de cada unidade vendida" />
              <Kpi cor={COR_PILAR.oque} rotulo="Faixa que mais vende" valor={faixa ? pct(faixa.valor) : "—"} nota={faixa ? `das vendas: ${ROTULO_PARTICIPACAO[`${faixa.metrica}:${faixa.dimensao}`]?.replace(/^Faixa/, "faixa")}` : undefined} />
            </div>
            <div className="flex flex-wrap items-stretch gap-4">
              <Tipologia dados={dados} />
              <Historico dados={dados} />
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              {mercado.participacoes.filter((p) => p.metrica !== "participacao_tipologia" && p === mercado.participacoes.filter((x) => x.metrica === p.metrica).sort((a, b) => b.valor - a.valor)[0]).map((p, i) => {
                const chave = `${p.metrica}:${p.dimensao}`;
                return (
                  <Card key={chave} className="gap-3">
                    <div className="flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold" style={{ color: "var(--text-title)" }}>{ROTULO_PARTICIPACAO[chave] ?? p.dimensao}</p>
                        <p className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{p.cidade} · {p.periodo}</p>
                      </div>
                      <span className="text-2xl font-bold tabular-nums" style={{ color: CORES_PART[i % CORES_PART.length] }}>{pct(p.valor)}</span>
                    </div>
                    <div className="flex h-2.5 overflow-hidden rounded-full" style={{ background: "var(--hover)" }}>
                      <motion.div className="h-full rounded-full" style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${CORES_PART[i % CORES_PART.length]} 30%, transparent), ${CORES_PART[i % CORES_PART.length]})` }} initial={{ width: 0 }} animate={{ width: `${p.valor}%` }} transition={{ duration: 0.8, delay: i * 0.06 }} />
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: "var(--text-body)" }}>{PORQUE_PARTICIPACAO[chave] ?? p.nota ?? ""}</p>
                    <Fonte>{p.fonte}</Fonte>
                  </Card>
                );
              })}
            </div>
          </motion.div>
        ) : (
          <motion.div key="clientes" className="flex flex-col gap-4" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            {vgv.comDados === 0 ? (
              <Vazio titulo="As vendas dos clientes entram aqui" texto={vgv.totalVendas ? `Há ${vgv.totalVendas} venda${vgv.totalVendas === 1 ? "" : "s"} no VGV nos últimos 12 meses, mas ainda sem tipologia, bairro e comprador. Os campos novos do cadastro e do formulário público preenchem esta visão.` : "Nenhuma venda registrada nos últimos 12 meses."} acao={<Link href="/clientes?tab=vgv" className="lc-btn mt-1 px-4 py-2 text-xs">Abrir o VGV</Link>} />
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <Kpi rotulo="Vendas com dados completos" valor={`${vgv.comDados} de ${vgv.totalVendas}`} nota="Registradas no VGV, 12 meses" />
                  <Kpi rotulo="VGV" valor={brl(vgv.vgvTotal)} />
                  <Kpi rotulo="Ticket médio" valor={brl(vgv.ticketMedio)} />
                  <Kpi rotulo="Tipologia que mais vende" valor={vgv.porTipologia[0]?.rotulo ?? "—"} nota={vgv.porTipologia[0] ? `${pct(vgv.porTipologia[0].pct)} das vendas` : undefined} />
                </div>
                <div className="grid gap-3 lg:grid-cols-3">
                  <ListaContagem titulo="Tipologia" itens={vgv.porTipologia} />
                  <ListaContagem titulo="Estágio da obra" itens={vgv.porEstagio} />
                  <ListaContagem titulo="Bairros" itens={vgv.porBairro} extra={(b) => ("m2Medio" in b && b.m2Medio ? `m² real ${brl(b.m2Medio as number)}` : undefined)} />
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const CORES_PART = ["#27a3ff", "#a3e635", "#f59e0b", "#f472b6"];

export function ListaContagem({ titulo, itens, extra, vazio = "Sem vendas com este dado ainda.", cor = "#27a3ff" }: { titulo: string; itens: Contagem[]; extra?: (c: Contagem) => string | undefined; vazio?: string; cor?: string }) {
  const max = Math.max(1, ...itens.map((i) => i.vendas));
  return (
    <Card>
      <Titulo titulo={titulo} />
      {itens.length ? itens.slice(0, 6).map((c, i) => (
        <Barra key={c.chave} rotulo={c.rotulo} valor={`${c.vendas} · ${pct(c.pct)}`} largura={(c.vendas / max) * 100} nota={extra?.(c)} delay={i * 0.04} cor={cor} apagada={i > 0} />
      )) : <Fonte>{vazio}</Fonte>}
    </Card>
  );
}

function Tipologia({ dados }: { dados: PacoteInteligencia }) {
  const partes = dados.mercado.participacoes.filter((p) => p.metrica === "participacao_tipologia");
  const soma = partes.reduce((s, p) => s + p.valor, 0);
  const itens = [...partes.map((p) => ({ chave: p.dimensao, valor: p.valor })), ...(soma > 0 && soma < 100 ? [{ chave: "outros", valor: Math.round((100 - soma) * 100) / 100 }] : [])];
  const [ativo, setAtivo] = useState(itens[0]?.chave ?? "apartamento");
  const cores: Record<string, string> = { apartamento: "linear-gradient(135deg, #27a3ff, #1d4ed8)", studio: "linear-gradient(135deg, #67e8f9, #06b6d4)", outros: "linear-gradient(135deg, #cbd5e1, #64748b)" };
  const sel = itens.find((i) => i.chave === ativo) ?? itens[0];
  const dor = dados.mercado.participacoes.find((p) => p.metrica === "participacao_dormitorios");
  return (
    <Card className="flex-[1_1_480px]" destaque={COR_PILAR.oque}>
      <Titulo icone={<Icone cor={COR_PILAR.oque}><PieChart size={15} /></Icone>} titulo="Tipologia vendida" sub="Cada parte da barra é a fatia das vendas. Toque para ver por que vende." />
      {itens.length ? (
        <>
          <div className="flex h-14 gap-[3px] overflow-hidden rounded-xl">
            {itens.map((i) => (
              <motion.button key={i.chave} type="button" aria-pressed={ativo === i.chave} onClick={() => setAtivo(i.chave)}
                className="flex min-w-0 flex-col items-start justify-center px-3 text-left text-black"
                initial={{ flexGrow: 0 }} animate={{ flexGrow: Math.max(i.valor, 9), opacity: ativo === i.chave ? 1 : 0.5 }} transition={{ duration: 0.7 }}
                style={{ flexBasis: 0, background: cores[i.chave] ?? "#b0b8c1", boxShadow: ativo === i.chave ? "inset 0 0 0 2px rgba(255,255,255,.6)" : undefined }}>
                <span className="text-[13px] font-bold">{pct(i.valor)}</span>
                {i.valor > 10 && <span className="truncate text-[11px]">{PORQUE_TIPOLOGIA[i.chave]?.rotulo ?? i.chave}</span>}
              </motion.button>
            ))}
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={sel?.chave} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <Porque titulo={`${PORQUE_TIPOLOGIA[sel?.chave ?? ""]?.rotulo ?? sel?.chave} · por que vende`}>{PORQUE_TIPOLOGIA[sel?.chave ?? ""]?.porque ?? "—"}</Porque>
            </motion.div>
          </AnimatePresence>
          {dor && <Fonte>{ROTULO_PARTICIPACAO[`${dor.metrica}:${dor.dimensao}`]}: {pct(dor.valor)} das vendas em {dor.periodo} · {dor.fonte}</Fonte>}
        </>
      ) : <Fonte>Sem dado público de tipologia carregado.</Fonte>}
    </Card>
  );
}

function Historico({ dados }: { dados: PacoteInteligencia }) {
  const serie = dados.mercado.joaoPessoa.historico;
  const [ponto, setPonto] = useState(serie.length - 1);
  if (serie.length < 2) return <Card className="flex-[1_1_380px]"><Titulo titulo="Histórico do m²" /><Fonte>Ainda há poucos pontos no histórico.</Fonte></Card>;
  const gid = "hist-grad";
  const W = 460, H = 220, x0 = 46, x1 = 440, y0 = 18, y1 = 190;
  const mes = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
  const a = mes(serie[0].mes), b = mes(serie[serie.length - 1].mes);
  const vmin = Math.floor(Math.min(...serie.map((s) => s.valor)) / 1000) * 1000, vmax = Math.ceil(Math.max(...serie.map((s) => s.valor)) / 1000) * 1000;
  const X = (m: string) => x0 + ((mes(m) - a) / Math.max(1, b - a)) * (x1 - x0);
  const Y = (v: number) => y1 - ((v - vmin) / Math.max(1, vmax - vmin)) * (y1 - y0);
  const linha = serie.map((s, i) => `${i ? "L" : "M"}${X(s.mes).toFixed(1)} ${Y(s.valor).toFixed(1)}`).join(" ");
  const alta = ((serie[serie.length - 1].valor / serie[0].valor - 1) * 100);
  // Rótulos do eixo sem encavalar: o último sempre aparece; os outros só com 56 px de folga.
  const rotulosVisiveis = new Set<number>([serie.length - 1]);
  let ultimoX = X(serie[serie.length - 1].mes);
  for (let i = serie.length - 2; i >= 0; i -= 1) { const x = X(serie[i].mes); if (ultimoX - x >= 56) { rotulosVisiveis.add(i); ultimoX = x; } }
  const p = serie[Math.min(ponto, serie.length - 1)];
  const px = X(p.mes), py = Y(p.valor), bx = px > W / 2 ? px - 134 : px + 10, by = Math.max(4, py - 20);
  return (
    <Card className="flex-[1_1_380px]">
      <Titulo icone={<Icone cor={COR_PILAR.oque}><LineChart size={15} /></Icone>} titulo={`O m² subiu ${pct(alta)} desde ${serie[0].rotulo}`} sub="Preço médio anunciado em João Pessoa (FipeZAP) · passe o mouse nos pontos" />
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Preço do m² em João Pessoa de ${brl(serie[0].valor)} a ${brl(serie[serie.length - 1].valor)}`} className="h-auto w-full">
        {[vmin, (vmin + vmax) / 2, vmax].map((v) => (
          <g key={v}><line x1={x0} x2={x1} y1={Y(v)} y2={Y(v)} stroke="var(--chart-grid)" /><text x={x0 - 6} y={Y(v) + 4} textAnchor="end" fontSize={10} fill="var(--muted-foreground)">{`${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`}</text></g>
        ))}
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#27a3ff" stopOpacity={0.45} /><stop offset="100%" stopColor="#27a3ff" stopOpacity={0} /></linearGradient>
          <linearGradient id={`${gid}-linha`} x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stopColor="#06b6d4" /><stop offset="100%" stopColor="#27a3ff" /></linearGradient>
        </defs>
        <path d={`${linha} L${X(serie[serie.length - 1].mes).toFixed(1)} ${y1} L${X(serie[0].mes).toFixed(1)} ${y1} Z`} fill={`url(#${gid})`} />
        <motion.path d={linha} fill="none" stroke={`url(#${gid}-linha)`} strokeWidth={3} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: "easeOut" }} />
        {serie.map((s, i) => (
          <g key={s.mes}>
            {rotulosVisiveis.has(i) && <text x={X(s.mes)} y={H - 6} textAnchor="middle" fontSize={9} fill="var(--muted-foreground)">{s.rotulo}</text>}
            <circle cx={X(s.mes)} cy={Y(s.valor)} r={ponto === i ? 7 : 4.5} fill="#27a3ff" stroke="var(--background)" strokeWidth={2} style={{ cursor: "pointer", transition: "r .2s" }} onMouseEnter={() => setPonto(i)} onFocus={() => setPonto(i)} tabIndex={0}><title>{`${s.rotulo}: ${brl(s.valor)}/m²`}</title></circle>
          </g>
        ))}
        <g style={{ pointerEvents: "none" }}>
          <rect x={bx} y={by} width={124} height={38} rx={8} fill="var(--popover)" stroke="var(--glass-border)" />
          <text x={bx + 62} y={by + 16} textAnchor="middle" fontSize={12} fontWeight={700} fill="var(--text-title)">{`${brl(p.valor)}/m²`}</text>
          <text x={bx + 62} y={by + 30} textAnchor="middle" fontSize={10} fill="var(--muted-foreground)">{p.rotulo}</text>
        </g>
      </svg>
    </Card>
  );
}
