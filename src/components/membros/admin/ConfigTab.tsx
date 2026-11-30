"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { MembroConfig } from "@/lib/membros/types";
import { adminApi, Field, inputClass } from "./shared";

export function ConfigTab({ config, onChanged }: { config: MembroConfig; onChanged: () => void }) {
  const [nome, setNome] = useState(config.nome_area);
  const [comunidade, setComunidade] = useState(config.link_comunidade ?? "");
  const [suporte, setSuporte] = useState(config.link_suporte ?? "");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setNome(config.nome_area);
    setComunidade(config.link_comunidade ?? "");
    setSuporte(config.link_suporte ?? "");
  }, [config]);

  async function salvar() {
    setSalvando(true);
    try {
      await adminApi("/config", "PUT", { nome_area: nome, link_comunidade: comunidade, link_suporte: suporte });
      toast.success("Configurações salvas");
      onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <section className="lc-card grid max-w-2xl gap-5 p-6">
      <Field label="Nome da área" hint="Aparece ao lado do logo da Genesy no topo da área do aluno.">
        <input className={inputClass} value={nome} onChange={(event) => setNome(event.target.value)} placeholder="Genesy Academy" />
      </Field>
      <Field label="Link do grupo dos alunos" hint="Grupo de WhatsApp, Telegram, Discord… Aparece no card “Comunidade” da página inicial.">
        <input className={inputClass} value={comunidade} onChange={(event) => setComunidade(event.target.value)} placeholder="https://chat.whatsapp.com/..." />
      </Field>
      <Field label="Link de suporte" hint="Botão “Grupo e suporte” do topo e contato para liberar formações bloqueadas. Ex.: https://wa.me/5585999999999">
        <input className={inputClass} value={suporte} onChange={(event) => setSuporte(event.target.value)} placeholder="https://wa.me/55..." />
      </Field>
      <div className="flex justify-end">
        <Button loading={salvando} onClick={() => void salvar()}>Salvar configurações</Button>
      </div>
    </section>
  );
}
