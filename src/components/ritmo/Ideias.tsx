"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { inputClass } from "@/components/membros/admin/shared";
import { ToggleRow } from "@/components/ui/FormControls";
import type { ConfigAvisos, Rodada } from "@/lib/ritmo/regras";
import { quando, ritmoApi } from "./api";

const HORA = 3_600_000;

/** De onde vêm as ideias: última rodada do Bruce, o que ele descartou e o pedido avulso. */
export function Ideias({ rodada, ligadas, onMudou, onRecarregar }: { rodada: Rodada | null; ligadas: boolean; onMudou: (p: { rodada?: Rodada; config?: Partial<ConfigAvisos> & Pick<ConfigAvisos, "ideias"> } & Record<string, unknown>) => void; onRecarregar: () => Promise<void> }) {
  const [tema, setTema] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const idade = rodada && !rodada.entregue_em ? Date.now() - new Date(rodada.pedida_em).getTime() : null;
  const escrevendo = idade !== null && idade < HORA;

  // Enquanto ele escreve, confere a cada 30 s se já chegou.
  useEffect(() => {
    if (!escrevendo) return;
    const t = setInterval(() => void onRecarregar(), 30_000);
    return () => clearInterval(t);
  }, [escrevendo, onRecarregar]);

  async function pedir() {
    setOcupado(true);
    try {
      const r = await ritmoApi<{ rodada: Rodada }>("/rodadas", "POST", { tema });
      onMudou({ rodada: r.rodada });
      setTema("");
      toast.success("Pedido enviado. O aviso chega quando estiver pronto.");
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível pedir"); }
    finally { setOcupado(false); }
  }
  async function ligar(ideias: boolean) {
    onMudou({ config: { ideias } });
    try { await ritmoApi("/avisos", "PUT", { ideias }); }
    catch (e) { onMudou({ config: { ideias: !ideias } }); toast.error(e instanceof Error ? e.message : "Não foi possível salvar"); }
  }

  return (
    <details className="rt-cartao rt-origem" open={escrevendo || undefined}>
      <summary>De onde vêm as ideias</summary>
      <div className="mt-3 grid gap-4">
        <p className="rt-suave" aria-live="polite">{!rodada ? "O Bruce lê as notícias da semana, os comentários do seu perfil e o que mais rendeu. Depois escreve as pautas na sua fala."
          : escrevendo ? "O Bruce está lendo as notícias e escrevendo. Costuma levar alguns minutos."
          : !rodada.entregue_em ? `O Bruce não entregou a rodada pedida ${quando(rodada.pedida_em).toLowerCase()}. Peça de novo; se repetir, ele pode estar desconectado.`
          : `${quando(rodada.entregue_em)}. ${rodada.resumo ?? (rodada.quantidade === 1 ? "1 ideia entregue." : `${rodada.quantidade} ideias entregues.`)}`}</p>
        {rodada?.entregue_em && rodada.descartes.length > 0 && <div><p className="font-semibold text-[var(--text-title)]">O que ele deixou de fora</p>{rodada.descartes.map((d) => <p key={d.assunto} className="rt-suave mt-1.5"><span className="text-[var(--text-title)]">{d.assunto}.</span> {d.motivo}</p>)}</div>}
        <ToggleRow checked={ligadas} onChange={(v) => void ligar(v)} title="Ideias automáticas" description="Toda segunda e quinta, às 7h30" />
        <form onSubmit={(e) => { e.preventDefault(); void pedir(); }}>
          <input aria-label="Assunto das ideias" value={tema} maxLength={200} onChange={(e) => setTema(e.target.value)} className={`${inputClass} w-full`} placeholder="Assunto (se quiser)" />
          <button type="submit" className="rt-b" disabled={ocupado || escrevendo}>{escrevendo ? "Escrevendo" : "Pedir ideias agora"}</button>
        </form>
      </div>
    </details>
  );
}
