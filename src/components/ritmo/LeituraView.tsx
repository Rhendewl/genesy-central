"use client";

// O topo da aba Números: a leitura dos posts virada em ação (o que fazer esta semana, os achados, o que mais deu certo).
import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import type { Acao, Achado, Leitura } from "@/lib/ritmo/leitura";
import { Barra, Cartao, Rotulo, Titulo } from "@/components/inicio/base";

const F = (x: number) => Math.round(x).toLocaleString("pt-BR");
const COR_BARRA = { reel: "var(--ini-coluna-hoje)", carrossel: "linear-gradient(90deg, var(--ini-verde-a), var(--ini-verde-b))", foto: "linear-gradient(90deg, #a86f12, #f5bd55)" } as const;
const TOM_COR = { ok: "#2f9e62", mal: "#e5484d", neu: "#d88a1c", az: "#1d7fd6" } as const;
const FMT = { reel: "REEL", carrossel: "CARROSSEL", foto: "FOTO" } as const;

function BotaoAcao({ acao, irPara, pequeno }: { acao: Acao; irPara?: (t: "pautas" | "torre") => void; pequeno?: boolean }) {
  const [estado, setEstado] = useState<"livre" | "indo" | "feito" | "erro">("livre");
  const rodar = async () => {
    if (acao.tipo === "ir") { irPara?.(acao.para === "torre" ? "torre" : "pautas"); return; }
    setEstado("indo");
    try {
      const r = await fetch("/api/ritmo/acoes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(acao) });
      setEstado(r.ok ? "feito" : "erro");
    } catch { setEstado("erro"); }
  };
  const texto = estado === "feito" ? (acao.tipo === "pedido" ? "Pedido pra próxima rodada" : "Pautas da fila ajustadas") : estado === "erro" ? "Não deu, tenta de novo" : acao.rotulo;
  return (
    <button type="button" className={`lt-bt${pequeno ? " lt-bt-p" : ""}${estado === "feito" ? " feito" : ""}`} disabled={estado === "indo" || estado === "feito"} onClick={() => void rodar()}>
      {estado === "indo" ? <Loader2 size={13} className="animate-spin" /> : estado === "feito" ? <Check size={13} /> : null}{texto}
    </button>
  );
}

function CardAchado({ a, ordem }: { a: Achado; ordem: number }) {
  const max = Math.max(1, ...(a.barras ?? []).map((b) => b.valor));
  return (
    <Cartao ordem={ordem} rotulo={a.titulo} className={`lt-card lt-${a.tom} nm-c4 p-5`}>
      <div className="lt-rot"><Rotulo>{a.rotulo}</Rotulo><span className={`lt-tag lt-${a.tom}`}>{a.tag}</span></div>
      <p className="lt-tit">{a.titulo}</p>
      {a.barras && <div className="lt-barras">{a.barras.map((b, i) => (
        <div key={b.rotulo}><span>{b.rotulo}</span>
          <Barra fracao={b.valor / max} atraso={0.2 + i * 0.06} altura={10} trilho fundo={b.cor === "reel" || b.cor === "carrossel" || b.cor === "foto" ? COR_BARRA[b.cor] : b.cor === "tom" ? TOM_COR[a.tom] : "color-mix(in srgb, var(--ini-texto-2) 45%, transparent)"} />
          <b>{F(b.valor)}</b></div>
      ))}</div>}
      <p className="lt-txt">{a.texto}</p>
      {a.acao && <div><BotaoAcao acao={a.acao} /></div>}
    </Cartao>
  );
}

export function LeituraView({ leitura, irPara }: { leitura: Leitura; irPara?: (t: "pautas" | "torre") => void }) {
  const { semana, achados, melhores } = leitura;
  if (!semana && !achados.length && !melhores.length) return null;
  const leads = achados.find((a) => a.id === "leads"), resto = achados.filter((a) => a.id !== "leads");
  return (
    <>
      {semana && (
        <Cartao ordem={0} rotulo="Leitura da semana" className={`lt-card lt-heroi lt-${semana.tom} nm-c12 p-6`}>
          <div className="lt-h-esq">
            <div className="lt-rot"><Rotulo>Leitura da semana</Rotulo><span className={`lt-tag lt-${semana.tom}`}>{semana.tag}</span></div>
            <p className="lt-tit lt-tit-g">{semana.titulo}</p>
            <p className="lt-txt">{semana.texto}</p>
            {semana.agora !== null && semana.antes !== null && <div className="lt-nums"><div><Rotulo>Últimas 4 semanas</Rotulo><p className="nm-g">{F(semana.agora)}</p></div><div><Rotulo>4 semanas antes</Rotulo><p className="nm-g lt-apagado">{F(semana.antes)}</p></div></div>}
          </div>
          {semana.passos.length > 0 && <div className="lt-h-dir">
            <Rotulo>O que fazer esta semana</Rotulo>
            <ol className="lt-passos">{semana.passos.map((p, i) => <li key={i}><i>{i + 1}</i><div><b>{p.titulo}</b><small>{p.detalhe}</small></div>{p.acao && <BotaoAcao acao={p.acao} irPara={irPara} pequeno />}</li>)}</ol>
          </div>}
        </Cartao>
      )}
      {resto.map((a, i) => <CardAchado key={a.id} a={a} ordem={1 + i} />)}
      {melhores.length > 0 && (
        <Cartao ordem={5} rotulo="O que mais deu certo" className="lt-card lt-az nm-c8 p-5">
          <div className="lt-rot"><Titulo>O que mais deu certo</Titulo><span className="lt-tag lt-az">as próximas pautas aprendem com estes</span></div>
          <div className="lt-melhores">{melhores.map((m, i) => (
            <div key={m.id} className="lt-post">
              <span className="lt-n">{i + 1}</span>
              <div className="min-w-0">
                <p className="lt-leg"><span className={`lt-fmt lt-fmt-${m.tipo}`}>{FMT[m.tipo]}</span>{m.link ? <a href={m.link} target="_blank" rel="noopener noreferrer">{m.legenda}</a> : m.legenda}</p>
                <div className="lt-selos">{m.selos.map((s) => <span key={s}>{s}</span>)}</div>
                <p className="lt-pq">Por quê: {m.porque}</p>
              </div>
              <BotaoAcao acao={m.acao} pequeno />
            </div>
          ))}</div>
        </Cartao>
      )}
      {leads && <CardAchado a={leads} ordem={6} />}
    </>
  );
}
