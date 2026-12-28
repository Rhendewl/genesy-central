"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { META, type Contagem } from "@/lib/ritmo/regras";
import { resumoDoAno, type SemanaTorre } from "@/lib/ritmo/torre";
import { Cartao } from "./base";

interface PautaResumo { titulo: string; status: string; tipo: string; publicar_em: string | null }
interface Estado {
  contagem: Contagem;
  pautas: PautaResumo[];
  andar: number;
  seq: number;
  fotos: { dia?: string; noite?: string };
}

const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const hora = (d: Date) => `${d.getHours()}h${d.getMinutes() ? String(d.getMinutes()).padStart(2, "0") : ""}`;
const mesmoDia = (a: Date, b: Date) => a.toDateString() === b.toDateString();

function frase(c: Contagem): string {
  const fr = Math.max(0, META.reel - c.reel), fc = Math.max(0, META.carrossel - c.carrossel);
  if (!fr && !fc) return "Meta da semana batida";
  const partes = [fr ? `${fr} ${fr === 1 ? "reel" : "reels"}` : "", fc ? `${fc} ${fc === 1 ? "carrossel" : "carrosséis"}` : ""].filter(Boolean);
  return `${fr + fc === 1 ? "Falta" : "Faltam"} ${partes.join(" e ")} até domingo`;
}

function Anel({ n }: { n: number }) {
  const r = 19, c = 2 * Math.PI * r;
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden className="shrink-0">
      <circle cx="24" cy="24" r={r} fill="none" stroke="rgba(255,255,255,.18)" strokeWidth="5" />
      <circle cx="24" cy="24" r={r} fill="none" stroke={n >= 3 ? "#34c477" : "#27a3ff"} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(c * n) / 3} ${c}`} transform="rotate(-90 24 24)" />
      <text x="24" y="28.5" textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">{n}/3</text>
    </svg>
  );
}

function Peca({ nome, on, tipo }: { nome: string; on: boolean; tipo: "reel" | "carrossel" }) {
  const cor = tipo === "reel" ? ["rgba(39,163,255,.26)", "#9fd3ff"] : ["rgba(52,196,119,.26)", "#9ff0c2"];
  return (
    <span className="inline-flex h-[26px] items-center gap-1.5 rounded-full pl-2 pr-2.5 text-[11.5px] font-semibold"
      style={{ background: on ? cor[0] : "rgba(255,255,255,.14)", color: on ? cor[1] : "rgba(255,255,255,.7)" }}>
      <i className="h-2 w-2 rounded-full" style={{ background: "currentColor", opacity: on ? 1 : 0.45 }} />{nome}
    </span>
  );
}

/** Andares desenhados, pra quando a torre ainda não tirou a foto dela. */
function Planta({ andar }: { andar: number }) {
  return (
    <svg viewBox="0 0 92 206" className="absolute bottom-3 right-10 h-[200px]" aria-hidden>
      {Array.from({ length: 52 }, (_, i) => {
        const t = i / 51, w = 50 - 12 * Math.sin(t * Math.PI) - 6 * t, off = Math.sin(t * 3.2) * 5, y = 196 - (i + 1) * 3.6;
        const feito = i < andar, obra = i === andar;
        return <rect key={i} x={46 - w / 2 + off} y={y} width={w} height={3.1} rx={1.2} fill={feito ? "#34c477" : obra ? "#27a3ff" : "#fff"} opacity={feito ? 0.95 : obra ? 0.6 : 0.14} />;
      })}
    </svg>
  );
}

/** O card da Obra Digital no Início: a foto da torre no progresso de hoje, a semana e a próxima ação. */
export function RitmoCard({ ordem, className }: { ordem: number; className?: string }) {
  const [e, setE] = useState<Estado | null>(null);
  const [sumiu, setSumiu] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const [a, t, f] = await Promise.all([
          fetch("/api/ritmo", { cache: "no-store" }).then((r) => { if (!r.ok) throw new Error(); return r.json(); }),
          fetch("/api/ritmo/torre", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
          fetch("/api/ritmo/foto", { cache: "no-store" }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
        ]) as [{ contagem: Contagem; pautas: PautaResumo[] }, { semanas: SemanaTorre[]; n: number } | null, Estado["fotos"]];
        const andar = t ? Math.max(1, Math.min(52, t.n)) : 1;
        const seq = t ? resumoDoAno(t.semanas, t.n).seq : 0;
        if (vivo) setE({ contagem: a.contagem, pautas: a.pautas, andar, seq, fotos: f ?? {} });
      } catch { if (vivo) setSumiu(true); }
    })();
    return () => { vivo = false; };
  }, []);

  if (sumiu) return null;

  const agora = new Date(), dia = agora.getHours() >= 6 && agora.getHours() < 18;
  const foto = e ? (dia ? e.fotos.dia ?? e.fotos.noite : e.fotos.noite ?? e.fotos.dia) : undefined;
  const c = e?.contagem;
  const fila = (e?.pautas ?? []).filter((p) => p.status === "pronta" || p.status === "gravada")
    .sort((x, y) => (x.publicar_em ? Date.parse(x.publicar_em) : Infinity) - (y.publicar_em ? Date.parse(y.publicar_em) : Infinity));
  const ideias = (e?.pautas ?? []).filter((p) => p.status === "sugerida").length;
  const noAr = c ? Math.min(c.reel, META.reel) + Math.min(c.carrossel, META.carrossel) : 0;
  const titulo = !c ? "" : noAr === 0 && !fila.length && ideias > 0 ? "Escolha as pautas da semana" : frase(c);

  let acao: { rotulo: string; texto: string; botao: string; href: string } = { rotulo: "Próxima rodada", texto: "segunda, 6h45", botao: "Ver a torre", href: "/ritmo?tela=torre" };
  const p = fila[0];
  if (p) {
    const d = p.publicar_em ? new Date(p.publicar_em) : null;
    const rotulo = p.status === "gravada" ? `Gravada${d ? ` · postar ${mesmoDia(d, agora) ? "hoje" : DIAS[d.getDay()]}, ${hora(d)}` : ""}`
      : d && mesmoDia(d, agora) ? "Para gravar hoje" : d ? `Próxima pauta · ${DIAS[d.getDay()]}, ${hora(d)}` : "Próxima pauta";
    acao = { rotulo, texto: p.titulo, botao: "Abrir", href: "/ritmo?tela=pautas" };
  } else if (ideias > 0) {
    acao = { rotulo: `${ideias} ${ideias === 1 ? "ideia" : "ideias"} no canteiro`, texto: "Escolha as 3 da semana", botao: "Abrir o canteiro", href: "/ritmo?tela=torre" };
  }

  return (
    <Cartao ordem={ordem} rotulo="Obra Digital" className={`relative min-h-[238px] overflow-hidden p-0 before:z-10 ${className ?? ""}`}>
      <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(160deg,#152238,#0a0f17)" }}>
        {foto ? <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${foto})` }} /> : e && <Planta andar={e.andar - 1} />}
      </div>
      <div aria-hidden className="absolute inset-0" style={{ background: "linear-gradient(90deg,rgba(5,9,14,.82) 0%,rgba(5,9,14,.55) 46%,rgba(5,9,14,0) 78%),linear-gradient(0deg,rgba(5,9,14,.55),transparent 45%)" }} />
      <div className="relative grid h-full min-h-[238px] grid-rows-[auto_1fr_auto] gap-2 px-5 pb-4 pt-[18px]">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-[12.5px] font-medium" style={{ color: "rgba(255,255,255,.72)" }}>Obra Digital</span>
          <Link href="/ritmo?tela=torre" className="whitespace-nowrap text-[12.5px] hover:underline" style={{ color: "rgba(255,255,255,.72)" }}>Ver a torre</Link>
        </div>
        {e && c ? (
          <div className="grid content-start gap-2.5">
            <div className="flex items-center gap-2.5">
              <Anel n={noAr} />
              <p className="max-w-[16ch] text-[22px] font-semibold leading-[1.12] tracking-tight" style={{ color: "#fff", textShadow: "0 1px 12px rgba(0,0,0,.4)" }}>{titulo}</p>
            </div>
            <div className="flex gap-1.5">
              <Peca nome="Reel 1" tipo="reel" on={c.reel >= 1} />
              <Peca nome="Reel 2" tipo="reel" on={c.reel >= 2} />
              <Peca nome="Carrossel" tipo="carrossel" on={c.carrossel >= 1} />
            </div>
            <p className="text-[12px]" style={{ color: "rgba(255,255,255,.75)" }}>
              <b className="font-semibold" style={{ color: "#fff" }}>{e.andar}º de 52 andares</b>{e.seq > 0 && <> · <b className="font-semibold" style={{ color: "#fff" }}>{e.seq} {e.seq === 1 ? "semana" : "semanas"}</b> na meta</>}
            </p>
          </div>
        ) : (
          <div className="grid content-start gap-2.5"><span className="ini-esqueleto inline-block h-12 w-56 opacity-40" /></div>
        )}
        {e && (
          <div className="flex items-center justify-between gap-3 pt-3" style={{ borderTop: "1px solid rgba(255,255,255,.16)" }}>
            <div className="min-w-0">
              <small className="block text-[11.5px]" style={{ color: "rgba(255,255,255,.66)" }}>{acao.rotulo}</small>
              <span className="block truncate text-[13.5px] font-semibold" style={{ color: "#fff" }}>{acao.texto}</span>
            </div>
            <Link href={acao.href} className="inline-flex h-[34px] shrink-0 items-center rounded-full bg-white px-3.5 text-[12.5px] font-semibold text-[#0b0e13] hover:bg-white/90">{acao.botao}</Link>
          </div>
        )}
      </div>
    </Cartao>
  );
}
