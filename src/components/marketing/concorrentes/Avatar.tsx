"use client";

import { useEffect, useState } from "react";

// Cor das iniciais enquanto a foto não chega: sai do @, então é sempre a mesma para o mesmo perfil.
const CORES = ["#3d6b8f", "#7a5a3c", "#3f7a63", "#6a5688", "#8a4a4f", "#56636f", "#8a6a2f", "#3a7482"];
const corDe = (t: string) => CORES[Array.from(t).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % CORES.length];
/** "Mafer Pizzoni | Marketing" vira "Mafer Pizzoni"; sem nome, o @. */
export const nomeCurto = (p: { name?: string | null; username: string }) => p.name?.split(/[|•·]/)[0].trim() || `@${p.username}`;
const iniciais = (p: { name?: string | null; username: string }) => {
  const partes = nomeCurto(p).replace(/^@/, "").split(/[\s._-]+/).filter((x) => /[A-Za-zÀ-ÿ0-9]/.test(x));
  return ((partes[0]?.[0] ?? "") + (partes[1]?.[0] ?? partes[0]?.[1] ?? "")).toUpperCase();
};

/** Foto do perfil no Instagram; sem foto (ou com o endereço vencido), as iniciais. */
export function Avatar({ perfil, tamanho = 38 }: { perfil: { username: string; name?: string | null; avatar_url?: string | null }; tamanho?: number }) {
  const url = perfil.avatar_url ?? null;
  const [falhou, setFalhou] = useState(false);
  useEffect(() => setFalhou(false), [url]);
  return (
    <span aria-hidden="true" className="cc-avatar" style={{ width: tamanho, height: tamanho, fontSize: Math.round(tamanho * 0.34), background: corDe(perfil.username) }}>
      {iniciais(perfil)}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url && !falhou && <img src={url} alt="" width={tamanho} height={tamanho} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFalhou(true)} />}
    </span>
  );
}
