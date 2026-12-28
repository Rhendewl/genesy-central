"use client";

import { useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { inputClass } from "@/components/membros/admin/shared";
import { ToggleRow } from "@/components/ui/FormControls";
import type { ConfigAvisos, Rodada } from "@/lib/ritmo/regras";
import { quando, ritmoApi } from "./api";

/** Abre uma conversa no Claude com o pedido pronto; as pautas voltam pelo conector Genesy. */
export const pedidoNoClaude = (tema: string) => `https://claude.ai/new?q=${encodeURIComponent([
  `Escreva 8 pautas novas (4 reels, 3 carrosséis e 1 frase de caderno, sem stories) para o meu Instagram${tema.trim() ? ` sobre ${tema.trim()}` : ""} e entregue na Obra Digital.`,
  "Use o conector Genesy: chame ritmo_sinais, siga o guia que ela traz, pesquise as notícias na web e entregue por ritmo_criar_pautas.",
].join(" "))}`;

/** De onde vêm as ideias: última rodada dos agentes do Claude, o que ficou de fora e o pedido avulso. */
export function Ideias({ rodada, ligadas, onMudou }: { rodada: Rodada | null; ligadas: boolean; onMudou: (p: { config: Pick<ConfigAvisos, "ideias"> }) => void }) {
  const [tema, setTema] = useState("");

  async function ligar(ideias: boolean) {
    onMudou({ config: { ideias } });
    try { await ritmoApi("/avisos", "PUT", { ideias }); }
    catch (e) { onMudou({ config: { ideias: !ideias } }); toast.error(e instanceof Error ? e.message : "Não foi possível salvar"); }
  }

  return (
    <details className="rt-cartao rt-origem">
      <summary>De onde vêm as ideias</summary>
      <div className="mt-3 grid gap-4">
        <p className="rt-suave">{!rodada?.entregue_em ? "Agentes do Claude leem as notícias da semana, os comentários do seu perfil e o que mais rendeu. Depois escrevem as pautas na sua fala, toda segunda e quinta cedo."
          : `${quando(rodada.entregue_em)}. ${rodada.resumo ?? (rodada.quantidade === 1 ? "1 ideia entregue." : `${rodada.quantidade} ideias entregues.`)}`}</p>
        {rodada?.entregue_em && rodada.descartes.length > 0 && <div><p className="font-semibold text-[var(--text-title)]">O que ficou de fora</p>{rodada.descartes.map((d) => <p key={d.assunto} className="rt-suave mt-1.5"><span className="text-[var(--text-title)]">{d.assunto}.</span> {d.motivo}</p>)}</div>}
        <ToggleRow checked={ligadas} onChange={(v) => void ligar(v)} title="Avisar quando chegar ideia" description="No celular, a partir das 8h" />
        <div className="grid gap-2">
          <input aria-label="Assunto das ideias" value={tema} maxLength={200} onChange={(e) => setTema(e.target.value)} className={`${inputClass} w-full`} placeholder="Assunto (se quiser)" />
          <a className="rt-b" href={pedidoNoClaude(tema)} target="_blank" rel="noreferrer">Pedir ideias no Claude<ArrowUpRight size={16} /></a>
        </div>
      </div>
    </details>
  );
}
