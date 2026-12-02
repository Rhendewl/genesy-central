"use client";

import { useRef, useState } from "react";
import { Clock, Copy, MessageSquare, Pencil, Pin, PinOff, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, inputClass, textareaClass } from "@/components/membros/admin/shared";
import { formatarTempo, lerTempo } from "@/lib/aovivo/agenda";
import type { AoVivoEvento, AoVivoRoteiroItem, RoteiroTipo } from "@/lib/aovivo/types";
import { aoVivoApi } from "./api";
import { PreviaVideo } from "./EventoEditor";

interface Props {
  evento: AoVivoEvento;
  roteiro: AoVivoRoteiroItem[];
  equipe: { id: string; nome: string }[];
  onMudou: () => Promise<void> | void;
}

interface Formulario {
  id: string | null;
  tempo: string;
  tipo: RoteiroTipo;
  autor: string; // "apresentador" ou id do perfil
  selo: "" | "Equipe" | "Apresentador";
  texto: string;
  botaoTexto: string;
  botaoUrl: string;
}

const VAZIO: Formulario = { id: null, tempo: "", tipo: "mensagem", autor: "apresentador", selo: "", texto: "", botaoTexto: "Quero garantir minha vaga", botaoUrl: "" };

const TIPOS: { key: RoteiroTipo; label: string }[] = [
  { key: "mensagem", label: "Mensagem no chat" },
  { key: "fixar", label: "Fixar no chat (oferta)" },
  { key: "desafixar", label: "Desafixar" },
];

export function RoteiroTab({ evento, roteiro, equipe, onMudou }: Props) {
  const [form, setForm] = useState<Formulario>(VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [tempoVideo, setTempoVideo] = useState(0);
  const videoRef = useRef<HTMLVideoElement>(null);

  function editar(item: AoVivoRoteiroItem) {
    setForm({
      id: item.id,
      tempo: formatarTempo(item.segundo),
      tipo: item.tipo,
      autor: item.autor_tipo === "membro" && item.autor_profile_id ? item.autor_profile_id : "apresentador",
      selo: item.selo === "Equipe" || item.selo === "Apresentador" ? item.selo : "",
      texto: item.texto,
      botaoTexto: item.botao_texto ?? "",
      botaoUrl: item.botao_url ?? "",
    });
    if (videoRef.current) videoRef.current.currentTime = item.segundo;
  }

  function duplicar(item: AoVivoRoteiroItem) {
    editar(item);
    setForm((f) => ({ ...f, id: null }));
  }

  async function salvar() {
    const segundo = lerTempo(form.tempo);
    if (segundo === null) {
      toast.error("Minuto inválido. Use 5:14 ou 1:02:03.");
      return;
    }
    setSalvando(true);
    try {
      const corpo = {
        segundo,
        tipo: form.tipo,
        autor_tipo: form.autor === "apresentador" ? "apresentador" : "membro",
        autor_profile_id: form.autor === "apresentador" ? null : form.autor,
        selo: form.selo || null,
        texto: form.texto,
        botao_texto: form.botaoTexto,
        botao_url: form.botaoUrl,
      };
      if (form.id) await aoVivoApi(`/${evento.id}/roteiro/${form.id}`, "PATCH", corpo);
      else await aoVivoApi(`/${evento.id}/roteiro`, "POST", corpo);
      toast.success(form.id ? "Ação atualizada" : "Ação adicionada ao roteiro");
      setForm({ ...VAZIO, autor: form.autor, selo: form.selo });
      await onMudou();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir(item: AoVivoRoteiroItem) {
    try {
      await aoVivoApi(`/${evento.id}/roteiro/${item.id}`, "DELETE");
      if (form.id === item.id) setForm(VAZIO);
      await onMudou();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir");
    }
  }

  const duracao = evento.video_duracao_seg;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-4">
        <div className="lc-card p-5">
          <div className="mb-4 flex flex-col gap-1">
            <h2 className="text-sm font-semibold text-[var(--text-title)]">Roteiro da sessão</h2>
            <p className="text-xs text-[var(--muted-foreground)]">
              Cada ação acontece sozinha no minuto do vídeo, igual em todas as sessões. Mensagens sem selo entram no chat como as de qualquer participante.
            </p>
          </div>

          {duracao > 0 && (
            <div className="relative mb-5 h-8">
              <div className="absolute inset-x-0 top-3 h-2 rounded-full bg-[var(--hover)]" />
              {roteiro.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  title={`${formatarTempo(r.segundo)} · ${r.texto || "Desafixar"}`}
                  onClick={() => editar(r)}
                  className="absolute top-1 h-6 w-1.5 -translate-x-1/2 rounded-full"
                  style={{ left: `${Math.min(100, (r.segundo / duracao) * 100)}%`, background: r.tipo === "mensagem" ? "var(--text-title)" : "#f97316" }}
                />
              ))}
              <div className="absolute inset-x-0 top-6 flex justify-between text-[10px] text-[var(--muted-foreground)]">
                <span>00:00</span>
                <span>{formatarTempo(duracao)}</span>
              </div>
            </div>
          )}

          {roteiro.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--muted-foreground)]">Nenhuma ação ainda. Use o formulário ao lado.</p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {roteiro.map((r) => (
                <div key={r.id} className="flex items-start gap-3 py-3" style={{ opacity: form.id === r.id ? 0.55 : 1 }}>
                  <span className="w-16 shrink-0 pt-0.5 text-sm font-semibold tabular-nums text-[var(--text-title)]">{formatarTempo(r.segundo)}</span>
                  <span className="mt-0.5 shrink-0 text-[var(--muted-foreground)]">
                    {r.tipo === "mensagem" ? <MessageSquare size={15} /> : r.tipo === "fixar" ? <Pin size={15} className="text-orange-400" /> : <PinOff size={15} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {r.tipo === "desafixar" ? "Desafixa a mensagem fixada" : r.autor_nome}
                      {r.selo ? ` · selo ${r.selo}` : r.tipo === "mensagem" ? " · sem selo" : ""}
                    </p>
                    {r.texto && <p className="break-words text-sm text-[var(--text-title)]">{r.texto}</p>}
                    {r.tipo === "fixar" && r.botao_url && (
                      <p className="mt-0.5 truncate text-[11px] text-[var(--muted-foreground)]">
                        Botão “{r.botao_texto || "Saiba mais"}” → {r.botao_url}
                      </p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-0.5">
                    <button type="button" aria-label="Editar" onClick={() => editar(r)} className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-[var(--text-title)]">
                      <Pencil size={14} />
                    </button>
                    <button type="button" aria-label="Duplicar" onClick={() => duplicar(r)} className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-[var(--text-title)]">
                      <Copy size={14} />
                    </button>
                    <button type="button" aria-label="Excluir" onClick={() => void excluir(r)} className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)] hover:text-red-400">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <div className="lc-card space-y-3 p-5">
          <PreviaVideo url={evento.video_url} videoRef={videoRef} onTempo={setTempoVideo} />
          {evento.video_url && (
            <Button variant="outline" size="sm" fullWidth icon={<Clock />} onClick={() => setForm((f) => ({ ...f, tempo: formatarTempo(tempoVideo) }))}>
              Usar o tempo do vídeo ({formatarTempo(tempoVideo)})
            </Button>
          )}
        </div>

        <div className="lc-card space-y-4 p-5">
          <h3 className="text-sm font-semibold text-[var(--text-title)]">{form.id ? "Editar ação" : "Nova ação"}</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Minuto do vídeo">
              <input className={`${inputClass} w-full`} value={form.tempo} onChange={(e) => setForm({ ...form, tempo: e.target.value })} placeholder="05:14" />
            </Field>
            <Field label="Tipo">
              <select className={`${inputClass} w-full`} value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value as RoteiroTipo })}>
                {TIPOS.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          {form.tipo !== "desafixar" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Enviar como">
                  <select className={`${inputClass} w-full`} value={form.autor} onChange={(e) => setForm({ ...form, autor: e.target.value })}>
                    <option value="apresentador">{evento.apresentador_nome || "Apresentador"} (apresentador)</option>
                    {equipe.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Aparência">
                  <select className={`${inputClass} w-full`} value={form.selo} onChange={(e) => setForm({ ...form, selo: e.target.value as Formulario["selo"] })}>
                    <option value="">Sem selo</option>
                    <option value="Equipe">Selo “Equipe”</option>
                    <option value="Apresentador">Selo “Apresentador”</option>
                  </select>
                </Field>
              </div>
              <Field label={form.tipo === "fixar" ? "Texto fixado" : "Mensagem"}>
                <textarea className={`${textareaClass} min-h-[84px] w-full`} value={form.texto} maxLength={500} onChange={(e) => setForm({ ...form, texto: e.target.value })} />
              </Field>
            </>
          )}

          {form.tipo === "fixar" && (
            <div className="grid gap-3">
              <Field label="Texto do botão">
                <input className={`${inputClass} w-full`} value={form.botaoTexto} onChange={(e) => setForm({ ...form, botaoTexto: e.target.value })} />
              </Field>
              <Field label="Link do botão (checkout)">
                <input className={`${inputClass} w-full`} value={form.botaoUrl} onChange={(e) => setForm({ ...form, botaoUrl: e.target.value.trim() })} placeholder="https://…" />
              </Field>
            </div>
          )}

          <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">“Enviar como” lista só o apresentador e quem tem login ativo na equipe.</p>
          <div className="flex justify-end gap-2">
            {form.id && (
              <Button variant="outline" size="sm" onClick={() => setForm(VAZIO)}>
                Cancelar
              </Button>
            )}
            <Button size="sm" loading={salvando} onClick={() => void salvar()}>
              {form.id ? "Salvar ação" : "Adicionar ao roteiro"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
