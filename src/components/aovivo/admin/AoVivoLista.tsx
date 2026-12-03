"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { CalendarClock, Copy, Plus, Radio } from "lucide-react";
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
            subtitle="Transmissões do seu vídeo com chat real, em aovivo.genesycompany.com"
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
            {eventos.map((e, i) => {
              const noAr = e.proxima ? Date.parse(e.proxima) <= Date.now() : false;
              return (
                <motion.div
                  key={e.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.04 }}
                  whileHover={{ y: -2 }}
                  className="lc-card group flex flex-col gap-4 rounded-2xl p-5"
                >
                  <Link href={`/ao-vivo/${e.id}`} className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0 text-[15px] font-semibold leading-snug text-[var(--text-title)]">{e.titulo || "Sem título"}</span>
                      <span className="flex shrink-0 flex-col items-end gap-1">
                        <StatusChip publicado={e.publicado} />
                        {e.demonstracao && <span className="rounded-full border border-dashed border-[var(--border)] px-2 py-0.5 text-[10px] text-[var(--muted-foreground)]">Demonstração</span>}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      {noAr ? (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-red-400">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" /> No ar agora
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-2 text-[var(--muted-foreground)]">
                          <CalendarClock size={15} />
                          {e.proxima ? rotuloSessao(e.proxima) : "Nenhuma transmissão marcada"}
                        </span>
                      )}
                    </div>
                    <div className="flex gap-4 text-xs text-[var(--muted-foreground)]">
                      <span>
                        <b className="text-base tabular-nums text-[var(--text-title)]">{e.inscritos}</b> inscritos
                      </span>
                      <span>
                        <b className="text-base tabular-nums text-[var(--text-title)]">{e.entraram}</b> assistiram
                      </span>
                    </div>
                  </Link>
                  <div className="mt-auto flex gap-2 border-t border-[var(--border)] pt-3">
                    <Link href={`/ao-vivo/${e.id}?aba=roteiro`} className="lc-btn flex-1 px-3 py-1.5 text-center text-xs">
                      Roteiro
                    </Link>
                    <button
                      type="button"
                      className="lc-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                      onClick={() => {
                        void navigator.clipboard.writeText(aoVivoUrlPublica(e.slug));
                        toast.success("Link de inscrição copiado");
                      }}
                    >
                      <Copy size={13} /> Link
                    </button>
                  </div>
                </motion.div>
              );
            })}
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
