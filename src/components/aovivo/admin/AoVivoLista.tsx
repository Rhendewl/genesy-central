"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Copy, Plus, Radio, Users } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { AdminModal, Field, StatusChip, inputClass } from "@/components/membros/admin/shared";
import { rotuloSessao } from "@/lib/aovivo/agenda";
import { aoVivoUrlPublica } from "@/lib/aovivo/host";
import { aoVivoApi, type EventoResumo } from "./api";

export function AoVivoLista() {
  const router = useRouter();
  const [eventos, setEventos] = useState<EventoResumo[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [novoAberto, setNovoAberto] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [criando, setCriando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const json = await aoVivoApi<{ eventos: EventoResumo[] }>("");
      setEventos(json.eventos);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function criar() {
    if (!titulo.trim()) return;
    setCriando(true);
    try {
      const json = await aoVivoApi<{ evento: { id: string } }>("", "POST", { titulo });
      router.push(`/ao-vivo/${json.evento.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível criar");
      setCriando(false);
    }
  }

  return (
    <div className="dashboard-geral-bg">
      <div className="mx-auto max-w-6xl space-y-6 px-4 pb-28 sm:px-6">
        <div className="-mx-4 sm:-mx-6">
          <Header
            title="Ao Vivo"
            subtitle="Sessões programadas do seu vídeo, com chat real, em aovivo.genesycompany.com"
            actions={
              <Button size="sm" icon={<Plus />} onClick={() => setNovoAberto(true)}>
                Novo evento
              </Button>
            }
          />
        </div>

        {!eventos ? (
          erro ? (
            <div className="lc-card p-8 text-center text-sm text-[var(--muted-foreground)]">
              {erro}
              <p className="mt-2 text-xs">Se as tabelas ainda não existem, rode o SQL do Ao Vivo no Supabase.</p>
            </div>
          ) : (
            <div className="lc-card h-56 animate-pulse" />
          )
        ) : eventos.length === 0 ? (
          <div className="lc-card flex flex-col items-center gap-3 p-10 text-center">
            <Radio size={26} className="text-[var(--muted-foreground)]" />
            <p className="text-sm font-semibold text-[var(--text-title)]">Nenhum evento ainda</p>
            <p className="max-w-sm text-xs text-[var(--muted-foreground)]">
              Crie um evento, coloque o vídeo, defina os horários e monte o roteiro de mensagens. Cada pessoa recebe um link só dela para a sessão escolhida.
            </p>
            <Button size="sm" icon={<Plus />} onClick={() => setNovoAberto(true)}>
              Criar o primeiro evento
            </Button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {eventos.map((e) => (
              <div key={e.id} className="lc-card flex flex-col gap-4 p-5">
                <div className="flex items-start justify-between gap-3">
                  <Link href={`/ao-vivo/${e.id}`} className="min-w-0 text-[15px] font-semibold text-[var(--text-title)] hover:underline">
                    {e.titulo || "Sem título"}
                  </Link>
                  <StatusChip publicado={e.publicado} />
                </div>
                <div className="flex flex-col gap-2 text-xs text-[var(--muted-foreground)]">
                  <span className="flex items-center gap-2">
                    <CalendarClock size={14} />
                    {e.publicado && e.proxima ? `Próxima: ${rotuloSessao(e.proxima)}` : e.publicado ? "Sem sessões na agenda" : "Rascunho"}
                  </span>
                  <span className="flex items-center gap-2">
                    <Users size={14} />
                    {e.inscritos} inscritos · {e.entraram} entraram
                  </span>
                </div>
                <div className="mt-auto flex gap-2">
                  <Link href={`/ao-vivo/${e.id}`} className="flex-1">
                    <Button variant="outline" size="sm" fullWidth>
                      Abrir
                    </Button>
                  </Link>
                  <Button
                    variant="outline"
                    size="sm"
                    icon={<Copy />}
                    onClick={() => {
                      void navigator.clipboard.writeText(aoVivoUrlPublica(e.slug));
                      toast.success("Link de inscrição copiado");
                    }}
                  >
                    Link
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <AdminModal
        open={novoAberto}
        title="Novo evento"
        subtitle="Você ajusta vídeo, horários e roteiro em seguida."
        onClose={() => setNovoAberto(false)}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setNovoAberto(false)}>
              Cancelar
            </Button>
            <Button size="sm" loading={criando} onClick={() => void criar()}>
              Criar evento
            </Button>
          </>
        }
      >
        <Field label="Nome da aula">
          <input
            className={`${inputClass} w-full`}
            value={titulo}
            autoFocus
            onChange={(ev) => setTitulo(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === "Enter") void criar();
            }}
            placeholder="Ex.: Aula gratuita — Do zero ao primeiro cliente"
          />
        </Field>
      </AdminModal>
    </div>
  );
}
