"use client";

import { useEffect, useId, useState } from "react";
import { ArrowUpRight, Bookmark, Check, Loader2, PencilLine, Play } from "lucide-react";
import { Barra } from "@/components/inicio/base";
import { instagramEmbed, safeInstagramLink } from "@/lib/marketing/competitor-domain";
import { nomeDoFormato, nomeDoHorario, type PostLido } from "@/lib/marketing/competitor-insights";
import { Avatar } from "./Avatar";
import { Capa } from "./Capa";
import { hora, n0, n1, n2, plural, quando } from "./formato";
import { Janela } from "./Janela";

type Ponto = { dia: number; curtidas: number | null; comentarios: number | null };
export type PerfilDaFicha = { id: string; username: string; name: string | null; avatar_url?: string | null };

function Curva({ lido }: { lido: PostLido }) {
  const id = useId().replace(/:/g, "");
  const [pontos, setPontos] = useState<Ponto[] | null>(null);
  useEffect(() => {
    let vivo = true;
    setPontos(null);
    fetch(`/api/marketing/competitors/curve?profile=${lido.post.profile_id}&post=${lido.post.id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { pontos: [] })).then((j) => { if (vivo) setPontos(j.pontos ?? []); }).catch(() => { if (vivo) setPontos([]); });
    return () => { vivo = false; };
  }, [lido.post.profile_id, lido.post.id]);
  if (!pontos) return <div className="ini-esqueleto h-[104px]" />;
  const comCurtidas = pontos.every((p) => p.curtidas !== null);
  const v = pontos.flatMap((p) => (p.comentarios === null ? [] : [{ dia: p.dia, v: p.comentarios + (comCurtidas ? p.curtidas! : 0) }]));
  const fim = v[v.length - 1];
  if (v.length < 2 || !fim.v) return <p className="cc-suave">{v.length === 1 && Date.now() - Date.parse(lido.post.published_at) < 3 * 86_400_000 ? "O crescimento aparece a partir da segunda coleta." : "Sem coletas suficientes nos primeiros dias deste post."}</p>;
  const x = (d: number) => ((d - v[0].dia) / (fim.dia - v[0].dia || 1)) * 400, y = (n: number) => 70 - (n / Math.max(...v.map((p) => p.v))) * 62;
  const linha = v.map((p, i) => `${i ? "L" : "M"}${x(p.dia).toFixed(1)} ${y(p.v).toFixed(1)}`).join(" ");
  const rotulo = (d: number) => (d < 1 ? "1º dia" : `${Math.ceil(d)}º dia`);
  return (
    <div>
      <p className="cc-entre"><b>Como cresceu</b><span className="cc-suave">de {n0(v[0].v)} para {n0(fim.v)} {comCurtidas ? "interações" : "comentários"}</span></p>
      <svg viewBox="0 0 400 76" preserveAspectRatio="none" className="cc-curva" role="img" aria-label={`De ${n0(v[0].v)} a ${n0(fim.v)} entre o ${rotulo(v[0].dia)} e o ${rotulo(fim.dia)}`}>
        <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#27a3ff" stopOpacity=".42" /><stop offset="1" stopColor="#27a3ff" stopOpacity="0" /></linearGradient></defs>
        <path d={`${linha} L400 76 L0 76 Z`} fill={`url(#${id})`} /><path d={linha} fill="none" stroke="#27a3ff" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <p className="cc-entre cc-suave"><span>{rotulo(v[0].dia)}</span><span>{rotulo(fim.dia)}</span></p>
    </div>
  );
}

export function Ficha({ lido, perfil, seu, guardado, podePauta, onGuardar, onFechar }: { lido: PostLido | null; perfil: PerfilDaFicha | null; seu: boolean; guardado: boolean | null; podePauta: boolean; onGuardar: () => void; onFechar: () => void }) {
  const [original, setOriginal] = useState(false);
  const [pauta, setPauta] = useState<"" | "indo" | "feita" | string>("");
  const chave = lido?.chave;
  useEffect(() => { setOriginal(false); setPauta(""); }, [chave]);
  // Mantém o último post na tela enquanto a janela se recolhe.
  const [ultimo, setUltimo] = useState<{ lido: PostLido; perfil: PerfilDaFicha } | null>(null);
  useEffect(() => { if (lido && perfil) setUltimo({ lido, perfil }); }, [lido, perfil]);
  const atual = lido && perfil ? { lido, perfil } : ultimo;
  if (!atual) return null;
  const { post, evidencia: e, vezes, gancho, assunto, pede, dia, faixa } = atual.lido, p = atual.perfil;
  const unidade = e.basis === "comments" ? "comentários" : "interações", formato = nomeDoFormato(post.media_type).toLowerCase();
  const embed = instagramEmbed(post.permalink), link = safeInstagramLink(post.permalink);
  const maior = Math.max(e.value ?? 0, e.baseline ?? 0, 1);
  const virarPauta = async () => {
    setPauta("indo");
    try {
      const r = await fetch("/api/marketing/competitors/pauta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile: post.profile_id, post: post.id, vezes }) });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error);
      setPauta("feita");
    } catch (erro) { setPauta(erro instanceof Error && erro.message ? erro.message : "Não foi possível levar para a Obra Digital. Tente de novo."); }
  };
  return (
    <Janela
      aberta={!!lido}
      onFechar={onFechar}
      titulo={`Post de @${p.username}`}
      largura={920}
      cabecalho={<div className="cc-quem"><Avatar perfil={p} tamanho={42} /><p><b>{seu ? "Você" : `@${p.username}`}</b><span>{nomeDoFormato(post.media_type)}, {quando(post.published_at)} às {hora(post.published_at)}</span></p></div>}
      rodape={seu ? undefined : <>
        {pauta && pauta !== "indo" && pauta !== "feita" && <p role="alert" className="cc-erro">{pauta}</p>}
        <div className="cc-par">
          {podePauta && (pauta === "feita"
            ? <a className="cc-botao cc-feito" href="/ritmo?tela=prancheta"><Check size={17} /> Abrir na Prancheta</a>
            : <button type="button" className="cc-botao cc-prata" disabled={pauta === "indo"} onClick={() => void virarPauta()}>{pauta === "indo" ? <Loader2 size={17} className="animate-spin" /> : <PencilLine size={17} />} Virar pauta</button>)}
          {guardado !== null && <button type="button" className="cc-botao" aria-pressed={guardado} onClick={onGuardar}><Bookmark size={17} fill={guardado ? "currentColor" : "none"} /> {guardado ? "Guardado" : "Guardar"}</button>}
        </div>
      </>}
    >
      <div className="cc-ficha">
        <div className="cc-coluna">
          {original && embed ? <iframe title="Publicação no Instagram" src={embed} loading="lazy" allow="encrypted-media; fullscreen" referrerPolicy="no-referrer" /> : <Capa lido={atual.lido} grande />}
          <div className="cc-par">
            {embed && !original && <button type="button" className="cc-botao" onClick={() => setOriginal(true)}><Play size={15} /> Ver aqui</button>}
            {link && <a className="cc-botao" href={link} target="_blank" rel="noopener noreferrer">Instagram <ArrowUpRight size={15} /></a>}
          </div>
        </div>
        <div className="cc-coluna">
          <div className="cc-vezes"><strong data-nivel={e.level}>{vezes === null ? "—" : `${n1(vezes)}×`}</strong><p>{vezes === null ? (e.value === null ? "A Meta não informou as métricas deste post." : `Ainda sem base: são precisos 5 posts em ${formato}, e há ${e.sample}.`) : `o que este perfil costuma ter de ${unidade} em ${formato}`}</p></div>
          {vezes !== null && <div className="cc-duas">
            <div><p className="cc-entre"><span>Este post</span><b>{n0(e.value!)} {unidade}</b></p><Barra fracao={e.value! / maior} trilho altura={12} /></div>
            <div><p className="cc-entre"><span>{seu ? "Sua média" : "Média dele"} em {formato}</span><b>{n1(e.baseline!)}</b></p><Barra fracao={e.baseline! / maior} fundo="var(--cc-neutro)" trilho altura={12} atraso={0.1} /></div>
          </div>}
          <dl className="cc-tres">
            <div><dd>{post.like_count === null ? "Ocultas" : n0(post.like_count)}</dd><dt>curtidas</dt></div>
            <div><dd>{post.comments_count === null ? "—" : n0(post.comments_count)}</dd><dt>comentários</dt></div>
            <div>{e.rank !== null && vezes !== null ? <><dd>{e.rank}º</dd><dt>de {plural(e.sample, "post", "posts")} em {formato}</dt></> : <><dd>{e.engagement === null ? "—" : `${n2(e.engagement)}%`}</dd><dt>dos seguidores</dt></>}</div>
          </dl>
          {!seu && <Curva lido={atual.lido} />}
          <div><p className="cc-rotulo">O que usou</p><ul className="cc-etiquetas">
            <li>{/\?[^A-Za-zÀ-ÿ0-9]*$/.test(gancho) ? "Abre com pergunta" : /^\D{0,2}\d/.test(gancho) ? "Abre com número" : "Abre com afirmação"}</li>
            <li>{pede ? "Pede comentário" : "Não pede comentário"}</li>
            {assunto && <li>{assunto}</li>}
            <li>{nomeDoHorario(dia, faixa)}</li>
          </ul></div>
          <div><p className="cc-rotulo">Legenda</p><p className="cc-legenda">{post.caption || "A Meta não informou a legenda."}</p></div>
        </div>
      </div>
    </Janela>
  );
}
