"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { bandeira, paisPorCodigo, paisesComSugeridos, type Pais } from "@/lib/paises";
import "./pais-picker.css";

const normaliza = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Bandeira do país (SVG em public/bandeiras). */
export function Bandeira({ codigo, tamanho = 20 }: { codigo: string; tamanho?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={bandeira(codigo)} alt="" width={tamanho} height={Math.round(tamanho * 2 / 3)} style={{ width: tamanho, height: Math.round(tamanho * 2 / 3), borderRadius: 3, objectFit: "cover", flex: "none", boxShadow: "0 0 0 1px rgba(15,23,42,.08)" }} />;
}

/**
 * Escolha de país com bandeiras: os sugeridos primeiro, depois todos, com busca.
 * `variante="ddi"` mostra só a bandeira e o DDI no botão (prefixo do telefone).
 */
export function PaisPicker({ value, onChange, sugeridos, variante = "pais", placeholder = "Selecione o país", required, className }: {
  value: string | null;
  onChange: (codigo: string) => void;
  sugeridos?: string[] | null;
  variante?: "pais" | "ddi";
  placeholder?: string;
  required?: boolean;
  className?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [montado, setMontado] = useState(false);
  const buscaRef = useRef<HTMLInputElement>(null);
  const atual = paisPorCodigo(value);
  const { sugeridos: topo, outros } = useMemo(() => paisesComSugeridos(sugeridos), [sugeridos]);

  useEffect(() => { setMontado(true); }, []);
  useEffect(() => {
    if (!aberto) return;
    setBusca("");
    const t = setTimeout(() => buscaRef.current?.focus(), 60);
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    window.addEventListener("keydown", esc);
    const corpo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { clearTimeout(t); window.removeEventListener("keydown", esc); document.body.style.overflow = corpo; };
  }, [aberto]);

  const chave = normaliza(busca);
  const filtra = (l: Pais[]) => chave ? l.filter((p) => normaliza(`${p.nome} ${p.codigo} +${p.ddi}`).includes(chave)) : l;
  const listaTopo = filtra(topo), listaOutros = filtra(outros);
  const escolher = (c: string) => { onChange(c); setAberto(false); };

  const item = (p: Pais) => (
    <button key={p.codigo} type="button" className={`pp-item${p.codigo === value ? " on" : ""}`} onClick={() => escolher(p.codigo)}>
      <Bandeira codigo={p.codigo} tamanho={24} />
      <span className="pp-nome">{p.nome}</span>
      <span className="pp-ddi">+{p.ddi}</span>
      {p.codigo === value && <Check size={16} className="pp-check" />}
    </button>
  );

  return (
    <>
      <button type="button" className={`pp-botao ${variante === "ddi" ? "ddi" : ""} ${className ?? ""}`} onClick={() => setAberto(true)} aria-haspopup="dialog" aria-label={variante === "ddi" ? `Código do país: ${atual ? `+${atual.ddi}` : "escolher"}` : "País"}>
        {atual ? <Bandeira codigo={atual.codigo} /> : null}
        {variante === "ddi"
          ? <span className="pp-v">{atual ? `+${atual.ddi}` : "+"}</span>
          : <span className={`pp-v${atual ? "" : " vazio"}`}>{atual ? atual.nome : placeholder}</span>}
        <ChevronDown size={15} className="pp-seta" />
      </button>
      {required && <input tabIndex={-1} aria-hidden required value={value ?? ""} onChange={() => {}} className="pp-req" />}
      {montado && aberto && createPortal(
        <div className="pp-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) setAberto(false); }}>
          <div className="pp-janela" role="dialog" aria-label="Escolha o país">
            <div className="pp-cab">
              <b>Escolha o país</b>
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar"><X size={18} /></button>
            </div>
            <label className="pp-busca"><Search size={16} /><input ref={buscaRef} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar país ou código (+351)" /></label>
            <div className="pp-lista">
              {listaTopo.length > 0 && <><div className="pp-grupo">Sugeridos</div>{listaTopo.map(item)}</>}
              {listaOutros.length > 0 && <><div className="pp-grupo">Todos os países</div>{listaOutros.map(item)}</>}
              {!listaTopo.length && !listaOutros.length && <p className="pp-vazio">Nenhum país com esse nome.</p>}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
