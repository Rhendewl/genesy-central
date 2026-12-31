"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { JanelaDeUsuario } from "@/components/usuarios/JanelaDeUsuario";
import { AvisoDePausa } from "@/components/usuarios/AvisoDePausa";
import { LIMITE_MENSAGEM_PAUSA, LIMITE_TITULO_PAUSA, MOTIVOS_DE_PAUSA, motivoDePausa, type PausaDeAcesso } from "@/lib/acesso-pausado";
import type { UserProfile } from "@/hooks/useUsers";

const rotulo = "text-[11px] font-medium uppercase tracking-widest text-[var(--muted-foreground)]";

export function PausarAcessoModal({ profile, salvando, onClose, onConfirm }: {
  profile: UserProfile;
  salvando: boolean;
  onClose: () => void;
  onConfirm: (pausa: PausaDeAcesso) => void;
}) {
  const jaPausado = Boolean(profile.pausado_em);
  const inicial = motivoDePausa(profile.pausa_motivo) ?? MOTIVOS_DE_PAUSA[0];
  const [motivo, setMotivo] = useState(inicial.key);
  const [titulo, setTitulo] = useState(profile.pausa_titulo ?? inicial.titulo);
  const [mensagem, setMensagem] = useState(profile.pausa_mensagem ?? inicial.mensagem);
  const completo = Boolean(titulo.trim() && mensagem.trim());

  function escolher(key: string) {
    const novo = motivoDePausa(key);
    if (!novo || key === motivo) return;
    setMotivo(key);
    setTitulo(novo.titulo);
    setMensagem(novo.mensagem);
  }

  return (
    <JanelaDeUsuario
      titulo={jaPausado ? "Trocar aviso da pausa" : "Pausar acesso"}
      subtitulo={profile.full_name}
      largura="max-w-3xl"
      onClose={onClose}
      rodape={<>
        <Button type="button" variant="outline" onClick={onClose} disabled={salvando}>Cancelar</Button>
        <Button type="button" variant="primary" disabled={!completo || salvando} onClick={() => onConfirm({ motivo, titulo: titulo.trim(), mensagem: mensagem.trim() })}>
          {salvando ? "Salvando…" : jaPausado ? "Salvar aviso" : "Pausar acesso"}
        </Button>
      </>}
    >
      <div className="grid gap-6 md:grid-cols-[260px_minmax(0,1fr)]">
        <div>
          <p className={rotulo}>Motivo</p>
          <div role="radiogroup" aria-label="Motivo da pausa" className="mt-2 space-y-1.5">
            {MOTIVOS_DE_PAUSA.map((opcao) => {
              const ativo = opcao.key === motivo;
              return (
                <button
                  key={opcao.key} type="button" role="radio" aria-checked={ativo} onClick={() => escolher(opcao.key)}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors hover:bg-[var(--hover)]"
                  style={{ background: ativo ? "var(--choice-active-bg)" : "transparent", borderColor: ativo ? "var(--choice-active-border)" : "var(--border)" }}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-medium text-[var(--text-title)]">{opcao.label}</span>
                    <span className="block text-[11px] text-[var(--muted-foreground)]">{opcao.descricao}</span>
                  </span>
                  {ativo && <Check size={15} className="shrink-0 text-[var(--text-title)]" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-w-0 space-y-4">
          <label className="block space-y-1.5">
            <span className={rotulo}>Título do aviso</span>
            <input value={titulo} maxLength={LIMITE_TITULO_PAUSA} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: Acesso pausado"
              className="lc-form-control h-11 w-full rounded-xl px-3.5 text-sm outline-none" />
          </label>
          <label className="block space-y-1.5">
            <span className={rotulo}>Mensagem</span>
            <textarea value={mensagem} maxLength={LIMITE_MENSAGEM_PAUSA} rows={4} onChange={(e) => setMensagem(e.target.value)} placeholder="O que a pessoa vai ler ao abrir a plataforma"
              className="lc-form-control w-full resize-none rounded-xl px-3.5 py-2.5 text-sm leading-6 outline-none" />
          </label>
          <div className="space-y-1.5">
            <span className={rotulo}>Como vai aparecer</span>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--hover)] px-5 py-6">
              <AvisoDePausa compacto titulo={titulo.trim() || "Título do aviso"} mensagem={mensagem.trim() || "A mensagem aparece aqui."} />
            </div>
          </div>
          <p className="text-xs leading-5 text-[var(--muted-foreground)]">
            A pessoa não consegue entrar, mas continua na roleta e recebendo os avisos dos leads dela. Nada é apagado.
          </p>
        </div>
      </div>
    </JanelaDeUsuario>
  );
}
