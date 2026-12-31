"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/Switch";
import { JanelaDeUsuario } from "@/components/usuarios/JanelaDeUsuario";
import { categoriasDoPapel } from "@/lib/notifications/categorias";
import type { UserProfile } from "@/hooks/useUsers";

export function NotificacoesModal({ profile, salvando, onClose, onSave }: {
  profile: UserProfile;
  salvando: boolean;
  onClose: () => void;
  onSave: (avisos: { ativos: boolean; desligados: string[] }) => void;
}) {
  const [ativos, setAtivos] = useState(profile.avisos_ativos);
  const [desligados, setDesligados] = useState(() => new Set(profile.avisos_desligados));
  const opcoes = categoriasDoPapel(profile.role);
  const grupos = Array.from(new Set(opcoes.map(({ grupo }) => grupo)));
  const ligadas = opcoes.filter(({ key }) => !desligados.has(key)).length;

  function mudar(keys: string[], ligar: boolean) {
    setDesligados((atual) => {
      const novo = new Set(atual);
      for (const key of keys) if (ligar) novo.delete(key); else novo.add(key);
      return novo;
    });
  }

  return (
    <JanelaDeUsuario
      titulo="Notificações"
      subtitulo={profile.full_name}
      largura="max-w-lg"
      onClose={onClose}
      rodape={<>
        <Button type="button" variant="outline" onClick={onClose} disabled={salvando}>Cancelar</Button>
        <Button type="button" variant="primary" disabled={salvando} onClick={() => onSave({ ativos, desligados: Array.from(desligados) })}>
          {salvando ? "Salvando…" : "Salvar"}
        </Button>
      </>}
    >
      <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--hover)] px-4 py-3.5">
        <div>
          <p className="text-sm font-semibold text-[var(--text-title)]">Receber notificações</p>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
            {ativos ? `${ligadas} de ${opcoes.length} tipos ligados` : "Tudo desligado, no celular e no sino"}
          </p>
        </div>
        <Switch checked={ativos} onChange={setAtivos} label="Receber notificações" />
      </div>

      <div className="mt-5 space-y-5 transition-opacity" style={{ opacity: ativos ? 1 : 0.4 }} {...(ativos ? {} : ({ inert: "" } as object))}>
        {grupos.map((grupo) => {
          const itens = opcoes.filter((opcao) => opcao.grupo === grupo);
          const algumaLigada = itens.some(({ key }) => !desligados.has(key));
          return (
            <section key={grupo}>
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-medium uppercase tracking-widest text-[var(--muted-foreground)]">{grupo}</h3>
                {itens.length > 1 && (
                  <button type="button" onClick={() => mudar(itens.map(({ key }) => key), !algumaLigada)} className="min-h-8 rounded-lg px-2 text-[11px] text-[var(--muted-foreground)] transition-colors hover:text-[var(--text-title)]">
                    {algumaLigada ? "Desligar todas" : "Ligar todas"}
                  </button>
                )}
              </div>
              <div className="mt-1 divide-y divide-[var(--border)]">
                {itens.map(({ key, label, descricao }) => (
                  <div key={key} className="flex min-h-14 items-center justify-between gap-4 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-[var(--text-title)]">{label}</p>
                      <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">{descricao}</p>
                    </div>
                    <Switch checked={!desligados.has(key)} onChange={(ligar) => mudar([key], ligar)} label={label} />
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </JanelaDeUsuario>
  );
}
