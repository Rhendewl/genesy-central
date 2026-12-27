"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { AdminModal } from "@/components/membros/admin/shared";
import { Segmented, ToggleRow } from "@/components/ui/FormControls";
import { SearchPicker } from "@/components/ui/SearchPicker";
import { TimeInput } from "@/components/ui/TimeInput";
import { useModalOpen } from "@/hooks/useModalOpen";
import { ensurePushSubscription } from "@/lib/notifications/push-client";
import { avisoDaPauta, type ConfigAvisos, type Pauta, type Tom } from "@/lib/ritmo/regras";
import { ritmoApi } from "./api";

const TONS: Array<{ value: Tom; label: string }> = [{ value: "leve", label: "Leve" }, { value: "direto", label: "Direto" }, { value: "firme", label: "Sem desculpa" }];

/** Preferências de aviso. Cada mudança salva na hora. */
export function Avisos({ config, contas, exemplo, onFechar, onMudou }: { config: ConfigAvisos; contas: string[]; exemplo: Pauta | null; onFechar: () => void; onMudou: (c: ConfigAvisos) => void }) {
  const [c, setC] = useState(config);
  const [aparelho, setAparelho] = useState<"vendo" | "ligado" | "desligado" | "bloqueado" | "sem">("vendo");
  const [ocupado, setOcupado] = useState(false);
  useModalOpen(true);

  useEffect(() => {
    if (!("Notification" in window) || !("PushManager" in window)) { setAparelho("sem"); return; }
    if (Notification.permission === "denied") { setAparelho("bloqueado"); return; }
    if (Notification.permission === "default") { setAparelho("desligado"); return; }
    let vivo = true;
    ensurePushSubscription().then((s) => vivo && setAparelho(s ? "ligado" : "desligado")).catch(() => vivo && setAparelho("desligado"));
    return () => { vivo = false; };
  }, []);

  async function mudar(parte: Partial<ConfigAvisos>) {
    const antes = c;
    setC({ ...c, ...parte });
    try {
      const r = await ritmoApi<{ config: ConfigAvisos }>("/avisos", "PUT", parte);
      setC(r.config);
      onMudou(r.config);
    } catch (e) {
      setC(antes);
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    }
  }

  async function ativar() {
    setOcupado(true);
    try {
      const s = await ensurePushSubscription({ requestPermission: true });
      if (s) { setAparelho("ligado"); await mudar({ ativo: true }); } else setAparelho(Notification.permission === "denied" ? "bloqueado" : "desligado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível ativar");
    } finally { setOcupado(false); }
  }

  async function testar() {
    setOcupado(true);
    try { await ritmoApi("/avisos", "POST"); toast.success("Aviso enviado. Confira a tela do aparelho."); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível enviar"); }
    finally { setOcupado(false); }
  }

  const previa = exemplo ? avisoDaPauta({ ...exemplo, publicar_em: exemplo.publicar_em ?? new Date().toISOString() }, c.tom) : null;
  return createPortal(
    <AdminModal open onClose={onFechar} title="Avisos no celular" width="max-w-lg">
      <div className="rt-cores grid gap-5">
        <div className="rt-cartao flex flex-col gap-3 p-4 text-sm">
          {aparelho === "ligado" ? <><p className="text-[var(--text-title)]">Este aparelho recebe os avisos.</p><button type="button" className="rt-b" disabled={ocupado} onClick={testar}>Mandar um teste agora</button></>
            : aparelho === "bloqueado" ? <p className="text-[var(--text-title)]">Os avisos estão bloqueados neste aparelho. Libere as notificações da Genesy nos ajustes do sistema e abra esta tela de novo.</p>
            : aparelho === "sem" ? <p className="text-[var(--text-title)]">Este navegador não recebe avisos. No iPhone, abra a Genesy pelo ícone da tela de início.</p>
            : <><p className="text-[var(--text-title)]">Este aparelho ainda não recebe avisos. Ative em cada aparelho que você usa.</p><button type="button" className="rt-b p" disabled={ocupado || aparelho === "vendo"} onClick={ativar}>Ativar neste aparelho</button></>}
        </div>
        <ToggleRow checked={c.ativo} onChange={(ativo) => void mudar({ ativo })} title="Avisos da Obra Digital" description="Até 3 por dia. Nada entre 21h e 8h." />
        {c.ativo && <>
          <div><p className="mb-1.5 text-xs font-semibold text-[var(--text-title)]">Horário da pauta do dia</p><TimeInput aria-label="Horário da pauta do dia" className="lc-form-control h-11 w-32 rounded-xl px-3 text-sm" popupZIndex={100} value={c.hora} onChange={(hora) => void mudar({ hora })} /></div>
          <div><p className="mb-1.5 text-xs font-semibold text-[var(--text-title)]">Tom</p><Segmented aria-label="Tom" columns={3} value={c.tom} onChange={(tom) => void mudar({ tom })} options={TONS} />
            {previa && <div className="rt-cartao mt-3 p-4 text-sm"><p className="font-semibold text-[var(--text-title)]">{previa.titulo}</p><p className="rt-suave mt-0.5">{previa.corpo}</p></div>}</div>
          <ToggleRow checked={c.relembrar} onChange={(relembrar) => void mudar({ relembrar })} title="Relembrar" description="3 horas depois, se a pauta ainda não foi gravada" />
          <ToggleRow checked={c.domingo} onChange={(domingo) => void mudar({ domingo })} title="Domingo" description="11h: escolher as pautas da semana. 18h: o que falta para fechar" />
        </>}
        <div><p className="mb-1.5 text-xs font-semibold text-[var(--text-title)]">Seu Instagram</p>
          <SearchPicker aria-label="Seu Instagram" items={contas.map((u) => ({ id: u, label: `@${u}` }))} value={c.instagram ?? ""} onChange={(v) => void mudar({ instagram: v || null })} allOption={{ label: "Não acompanhar", value: "" }} size="lg" />
          <p className="rt-suave mt-1.5 text-xs">Quando um reel ou carrossel sair nessa conta, a pauta do dia é marcada como postada. Stories você marca à mão.</p></div>
      </div>
    </AdminModal>,
    document.body,
  );
}
