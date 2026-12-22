"use client";

import { DateTimeInput } from "@/components/ui/DateInput";
import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, BarChart3, CalendarDays, ImageIcon, Layers, MessageSquareText, Plus, Scissors, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { Field, inputClass, textareaClass } from "@/components/membros/admin/shared";
import { Switch } from "@/components/ui/Switch";
import { INTERVALO_SEQUENCIA_MS, LIMITE_LER_MAIS, MAX_BLOCOS, SUGERIR_DIVISAO, MAX_PERGUNTA, MAX_TEXTO_GRUPO, dividirEmBlocos, type GrupoPost, type TipoPost } from "@/lib/whatsapp-grupo/rules";
import { enviarArquivo } from "./api";
import { Etiqueta, VERDE } from "./pecas";

// Editor de postagem do grupo: mensagem única ou sequência de blocos (texto,
// imagem, enquete, evento) que saem em ordem, poucos segundos um depois do outro.

export const FUSO = "America/Fortaleza";
export const TIPOS: { id: TipoPost; rotulo: string; icone: typeof MessageSquareText }[] = [
  { id: "texto", rotulo: "Texto", icone: MessageSquareText },
  { id: "imagem", rotulo: "Imagem", icone: ImageIcon },
  { id: "enquete", rotulo: "Enquete", icone: BarChart3 },
  { id: "evento", rotulo: "Evento", icone: CalendarDays },
];

// Fortaleza não tem horário de verão: o campo de data e hora do navegador é lido como -03:00.
export const isoParaCampo = (iso: string | null | undefined) => {
  if (!iso) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
export const campoParaIso = (v: string) => (v ? new Date(`${v}:00-03:00`).toISOString() : "");

/** Negrito (*x*), itálico (_x_) e tachado (~x~) do WhatsApp na prévia. */
export function Formatado({ texto }: { texto: string }) {
  const partes = texto.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g);
  return (
    <>
      {partes.map((p, i) =>
        /^\*[^*\n]+\*$/.test(p) ? <strong key={i}>{p.slice(1, -1)}</strong>
        : /^_[^_\n]+_$/.test(p) ? <em key={i}>{p.slice(1, -1)}</em>
        : /^~[^~\n]+~$/.test(p) ? <s key={i}>{p.slice(1, -1)}</s>
        : <span key={i}>{p}</span>,
      )}
    </>
  );
}

export interface Bloco {
  chave: string;
  tipo: TipoPost;
  texto: string;
  imagem_url: string;
  opcoes: string[];
  multipla: boolean;
  evento_nome: string;
  evento_inicio: string;
  evento_fim: string;
  evento_link: string;
  evento_local: string;
  link_agenda: boolean;
}

export interface Rascunho {
  /** Postagem avulsa sendo editada. */
  id: string | null;
  /** Sequência sendo editada. */
  sequencia_id: string | null;
  modo: "unica" | "sequencia";
  titulo: string;
  agendada_para: string;
  blocos: Bloco[];
}

let contador = 0;
const chave = () => `b${Date.now().toString(36)}${(contador++).toString(36)}`;

export const blocoVazio = (tipo: TipoPost = "texto", texto = ""): Bloco => ({
  chave: chave(), tipo, texto, imagem_url: "", opcoes: ["", ""], multipla: false,
  evento_nome: "", evento_inicio: "", evento_fim: "", evento_link: "", evento_local: "", link_agenda: false,
});

export function novoRascunho(): Rascunho {
  const amanha = isoParaCampo(new Date(Date.now() + 86_400_000).toISOString()).slice(0, 10);
  return { id: null, sequencia_id: null, modo: "unica", titulo: "", agendada_para: `${amanha}T08:00`, blocos: [blocoVazio()] };
}

const blocoDe = (p: GrupoPost): Bloco => ({
  chave: chave(), tipo: p.tipo, texto: p.texto, imagem_url: p.imagem_url ?? "",
  opcoes: p.enquete_opcoes?.length ? p.enquete_opcoes : ["", ""], multipla: p.enquete_multipla,
  evento_nome: p.evento_nome ?? "", evento_inicio: isoParaCampo(p.evento_inicio), evento_fim: isoParaCampo(p.evento_fim),
  evento_link: p.evento_link ?? "", evento_local: p.evento_local ?? "", link_agenda: p.evento_link_agenda,
});

/** Uma postagem avulsa ou os blocos de uma sequência (já em ordem). */
export function rascunhoDe(posts: GrupoPost[]): Rascunho {
  const primeiro = posts[0];
  const seq = primeiro.sequencia_id;
  return {
    id: seq ? null : primeiro.id,
    sequencia_id: seq,
    modo: seq ? "sequencia" : "unica",
    titulo: primeiro.titulo,
    agendada_para: isoParaCampo(primeiro.agendada_para),
    blocos: posts.map(blocoDe),
  };
}

export const corpoDoBloco = (b: Bloco) => ({
  tipo: b.tipo, texto: b.texto, imagem_url: b.imagem_url,
  enquete_opcoes: b.opcoes, enquete_multipla: b.multipla,
  evento_nome: b.evento_nome, evento_inicio: campoParaIso(b.evento_inicio), evento_fim: campoParaIso(b.evento_fim),
  evento_link: b.evento_link, evento_local: b.evento_local, evento_link_agenda: b.link_agenda,
});

/** Corpo para a API: postagem avulsa (campos soltos) ou sequência ({ blocos }). */
export function corpoDoRascunho(f: Rascunho, status: "rascunho" | "agendada") {
  const comum = { titulo: f.titulo, agendada_para: campoParaIso(f.agendada_para), status };
  if (f.blocos.length === 1 && !f.sequencia_id) return { ...comum, ...corpoDoBloco(f.blocos[0]) };
  return { ...comum, blocos: f.blocos.map(corpoDoBloco) };
}

export function Bolha({ children }: { children: React.ReactNode }) {
  return <div className="max-w-[300px] rounded-[4px_12px_12px_12px] px-3 py-2.5 text-[13px] leading-[1.45] text-[#e9edef]" style={{ background: "#1f2c34" }}>{children}</div>;
}

export function PreviaBloco({ b }: { b: Bloco }) {
  if (b.tipo === "enquete") {
    return (
      <Bolha>
        <div className="space-y-2">
          <p className="font-semibold">{b.texto || <span className="opacity-50">Pergunta da enquete</span>}</p>
          <p className="text-[11px] text-[#8696a0]">{b.multipla ? "Selecione uma ou mais opções" : "Selecione uma opção"}</p>
          {b.opcoes.filter((o) => o.trim()).map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className={`h-4 w-4 shrink-0 border border-[#8696a0] ${b.multipla ? "rounded" : "rounded-full"}`} />
              <span className="min-w-0 flex-1 break-words">{o}</span>
            </div>
          ))}
        </div>
      </Bolha>
    );
  }
  if (b.tipo === "evento") {
    const quando = b.evento_inicio ? new Date(campoParaIso(b.evento_inicio)).toLocaleString("pt-BR", { timeZone: FUSO, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";
    return (
      <>
        <Bolha>
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[#25d366]"><CalendarDays size={15} /><span className="text-[11px] font-semibold uppercase tracking-wide">Evento</span></div>
            <p className="font-semibold">{b.evento_nome || <span className="opacity-50">Nome do evento</span>}</p>
            {quando && <p className="text-[12px] text-[#8696a0]">{quando}</p>}
            {b.texto && <p className="whitespace-pre-wrap break-words"><Formatado texto={b.texto} /></p>}
            {b.evento_link && <p className="truncate text-[#53bdeb]">{b.evento_link}</p>}
          </div>
        </Bolha>
        {b.link_agenda && b.evento_nome && b.evento_inicio && (
          <Bolha>
            <p className="whitespace-pre-wrap break-words">📅 <strong>{b.evento_nome}</strong>{`\n${quando}\n\nAdicionar à agenda: `}<span className="text-[#53bdeb]">calendar.google.com/…</span></p>
          </Bolha>
        )}
      </>
    );
  }
  return (
    <Bolha>
      {b.tipo === "imagem" && (b.imagem_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={b.imagem_url} alt="" className="mb-2 max-h-52 w-full rounded-lg object-cover" />
      ) : <div className="mb-2 flex h-28 items-center justify-center rounded-lg text-xs text-[#8696a0]" style={{ background: "#17232b" }}>Imagem</div>)}
      {b.texto ? (
        <p className={`whitespace-pre-wrap break-words ${b.tipo === "texto" && b.texto.length > LIMITE_LER_MAIS ? "line-clamp-[14]" : ""}`}><Formatado texto={b.texto} /></p>
      ) : b.tipo === "texto" ? <p className="opacity-50">A mensagem aparece aqui</p> : null}
      {b.tipo === "texto" && b.texto.length > LIMITE_LER_MAIS && <p className="mt-1 text-[12px] font-semibold text-[#53bdeb]">Ler mais</p>}
    </Bolha>
  );
}

export function PreviaGrupo({ f, grupo }: { f: Rascunho; grupo: string }) {
  return (
    <div className="rounded-2xl p-4" style={{ background: "#0b141a" }}>
      <p className="mb-2 truncate text-[11px] font-semibold text-[#8696a0]">{grupo}</p>
      <div className="space-y-1.5">
        {f.blocos.map((b) => <PreviaBloco key={b.chave} b={b} />)}
      </div>
    </div>
  );
}

export function SeletorTipo({ tipo, onChange, permitidos }: { tipo: TipoPost; onChange: (t: TipoPost) => void; permitidos?: TipoPost[] }) {
  const lista = permitidos ? TIPOS.filter((t) => permitidos.includes(t.id)) : TIPOS;
  return (
    <div className={`grid grid-cols-2 gap-1.5 ${lista.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-4"}`}>
      {lista.map((t) => (
        <button key={t.id} type="button" onClick={() => onChange(t.id)} aria-pressed={tipo === t.id}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-full text-[13px] font-semibold transition"
          style={tipo === t.id ? { background: "rgba(37,211,102,.16)", color: "var(--text-title)", boxShadow: "inset 0 0 0 1px rgba(37,211,102,.5)" } : { background: "color-mix(in srgb, var(--text-title) 6%, transparent)", color: "var(--muted-foreground)" }}>
          <t.icone size={15} style={tipo === t.id ? { color: VERDE } : undefined} />{t.rotulo}
        </button>
      ))}
    </div>
  );
}

export function CamposDoBloco({ b, mudar, onDividir, compacto = false, tipos }: { b: Bloco; mudar: (m: Partial<Bloco>) => void; onDividir: () => void; compacto?: boolean; tipos?: TipoPost[] }) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [subindo, setSubindo] = useState(false);
  const longo = b.tipo === "texto" && b.texto.length > LIMITE_LER_MAIS;
  const partes = b.tipo === "texto" && b.texto.length > SUGERIR_DIVISAO ? dividirEmBlocos(b.texto).length : 0;

  async function anexar(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Escolha uma imagem (JPG, PNG ou WebP).");
      return;
    }
    setSubindo(true);
    try {
      const m = await enviarArquivo(file);
      mudar({ imagem_url: String(m.midia_url) });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível anexar");
    } finally {
      setSubindo(false);
      if (arquivo.current) arquivo.current.value = "";
    }
  }

  const max = b.tipo === "enquete" ? MAX_PERGUNTA : MAX_TEXTO_GRUPO;
  return (
    <div className="space-y-4">
      <SeletorTipo tipo={b.tipo} onChange={(tipo) => mudar({ tipo })} permitidos={tipos} />

      {b.tipo === "imagem" && (
        <Field label="Imagem">
          <div className="flex flex-wrap items-center gap-2">
            <Botao carregando={subindo} icone={<ImageIcon size={13} />} onClick={() => arquivo.current?.click()}>{b.imagem_url ? "Trocar imagem" : "Escolher imagem"}</Botao>
            {b.imagem_url && <Etiqueta tom="verde">Imagem anexada</Etiqueta>}
            <input ref={arquivo} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void anexar(e.target.files?.[0])} />
          </div>
        </Field>
      )}

      {b.tipo === "evento" && (
        <>
          <Field label="Nome do evento"><input value={b.evento_nome} maxLength={120} onChange={(e) => mudar({ evento_nome: e.target.value })} placeholder="Ex.: Aula ao vivo: do lead à visita" className={`${inputClass} w-full`} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Começa"><DateTimeInput value={b.evento_inicio} onChange={(e) => mudar({ evento_inicio: e.target.value })} className={`${inputClass} w-full`} /></Field>
            <Field label="Termina (vazio = 1 hora depois)"><DateTimeInput value={b.evento_fim} onChange={(e) => mudar({ evento_fim: e.target.value })} className={`${inputClass} w-full`} /></Field>
          </div>
          <Field label="Link da chamada (opcional)"><input value={b.evento_link} onChange={(e) => mudar({ evento_link: e.target.value })} placeholder="https://meet.google.com/…" className={`${inputClass} w-full`} /></Field>
          <label className="flex items-start gap-3 rounded-2xl p-3 text-xs leading-5 text-[var(--muted-foreground)]" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
            <Switch checked={b.link_agenda} label="Link da agenda" onChange={(v) => mudar({ link_agenda: v })} />
            <span><span className="block text-sm font-semibold text-[var(--text-title)]">Mandar também o link &quot;adicionar à agenda&quot;</span>Logo depois do evento sai um texto com a data e um link do Google Agenda. Garante o convite mesmo em aparelhos que não mostram o evento do WhatsApp.</span>
          </label>
        </>
      )}

      <Field
        label={b.tipo === "enquete" ? "Pergunta" : b.tipo === "imagem" ? "Legenda" : b.tipo === "evento" ? "Descrição (opcional)" : "Mensagem"}
        hint={b.tipo === "enquete" ? `Até ${MAX_PERGUNTA} caracteres.` : "*negrito*, _itálico_ e ~tachado~ funcionam como no WhatsApp."}
      >
        <textarea value={b.texto} onChange={(e) => mudar({ texto: e.target.value.slice(0, max) })} rows={b.tipo === "enquete" ? 2 : compacto ? 4 : 7} className={`${textareaClass} w-full`} style={{ minHeight: b.tipo === "enquete" ? 70 : compacto ? 110 : 180 }} />
        <span className={`mt-1 block text-right text-[11px] tabular-nums ${longo ? "text-amber-400" : "text-[var(--muted-foreground)]"}`}>{b.texto.length}/{max}</span>
      </Field>

      {(longo || partes > 1) && (
        <div className="flex flex-col gap-2 rounded-2xl p-3 text-xs leading-5 text-[var(--muted-foreground)] sm:flex-row sm:items-center sm:justify-between" style={longo ? { background: "rgba(245,158,11,.08)", boxShadow: "inset 0 0 0 1px rgba(245,158,11,.3)" } : { background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
          <span>
            {longo ? `Com mais de ${LIMITE_LER_MAIS} caracteres, o WhatsApp pode cortar com "Ler mais".` : "Texto com vários parágrafos."}
            {partes > 1 ? ` Dá para mandar em ${partes} blocos, um por parágrafo, em sequência.` : " Separe os parágrafos com uma linha em branco para dividir em blocos."}
          </span>
          {partes > 1 && <Botao className="w-full sm:w-auto" icone={<Scissors size={13} />} onClick={onDividir}>Dividir em {partes} blocos</Botao>}
        </div>
      )}

      {b.tipo === "enquete" && (
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[var(--text-title)]">Opções</span>
          {b.opcoes.map((o, i) => (
            <div key={i} className="flex items-center gap-2">
              <input value={o} maxLength={100} onChange={(e) => mudar({ opcoes: b.opcoes.map((x, j) => (j === i ? e.target.value : x)) })} placeholder={`Opção ${i + 1}`} className={`${inputClass} w-full`} />
              {b.opcoes.length > 2 && <Botao variante="fantasma" tamanho="icone" aria-label={`Remover opção ${i + 1}`} icone={<X size={14} />} onClick={() => mudar({ opcoes: b.opcoes.filter((_, j) => j !== i) })} />}
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {b.opcoes.length < 12 && <Botao variante="fantasma" icone={<Plus size={13} />} onClick={() => mudar({ opcoes: [...b.opcoes, ""] })}>Adicionar opção</Botao>}
            <label className="flex items-center gap-2 text-xs text-[var(--text-title)]">
              <Switch checked={b.multipla} label="Várias respostas" onChange={(v) => mudar({ multipla: v })} />
              Permitir várias respostas
            </label>
          </div>
        </div>
      )}
    </div>
  );
}

export function EditorPostagem({ form, setForm, grupo }: { form: Rascunho; setForm: (f: Rascunho) => void; grupo: string }) {
  const sequencia = form.modo === "sequencia";
  const mudarBloco = (i: number, m: Partial<Bloco>) => setForm({ ...form, blocos: form.blocos.map((b, j) => (j === i ? { ...b, ...m } : b)) });
  const mover = (i: number, d: -1 | 1) => {
    const blocos = [...form.blocos];
    [blocos[i], blocos[i + d]] = [blocos[i + d], blocos[i]];
    setForm({ ...form, blocos });
  };
  const adicionar = (tipo: TipoPost) => {
    if (form.blocos.length >= MAX_BLOCOS) {
      toast.error(`Uma sequência tem no máximo ${MAX_BLOCOS} blocos.`);
      return;
    }
    setForm({ ...form, modo: "sequencia", blocos: [...form.blocos, blocoVazio(tipo)] });
  };
  const dividir = (i: number) => {
    const partes = dividirEmBlocos(form.blocos[i].texto);
    const novos = partes.map((t) => blocoVazio("texto", t));
    const blocos = [...form.blocos.slice(0, i), ...novos, ...form.blocos.slice(i + 1)];
    if (blocos.length > MAX_BLOCOS) {
      toast.error(`Ficaria com ${blocos.length} blocos; o máximo é ${MAX_BLOCOS}. Junte alguns parágrafos antes.`);
      return;
    }
    setForm({ ...form, modo: "sequencia", blocos });
    toast.success(`Dividido em ${novos.length} blocos`);
  };

  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-1.5 rounded-full p-1" style={{ background: "color-mix(in srgb, var(--text-title) 6%, transparent)" }}>
          {([["unica", "Mensagem única", MessageSquareText], ["sequencia", "Sequência", Layers]] as const).map(([id, rotulo, Icone]) => {
            const ativo = form.modo === id;
            const bloqueado = id === "unica" && form.blocos.length > 1;
            return (
              <button key={id} type="button" disabled={bloqueado} title={bloqueado ? "Remova os blocos extras para voltar a uma mensagem só" : undefined}
                onClick={() => setForm({ ...form, modo: id })} aria-pressed={ativo}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-full text-[13px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40"
                style={ativo ? { background: "rgba(37,211,102,.18)", color: "var(--text-title)", boxShadow: "inset 0 0 0 1px rgba(37,211,102,.5)" } : { color: "var(--muted-foreground)" }}>
                <Icone size={14} style={ativo ? { color: VERDE } : undefined} />{rotulo}
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Sai em"><DateTimeInput value={form.agendada_para} onChange={(e) => setForm({ ...form, agendada_para: e.target.value })} className={`${inputClass} w-full`} /></Field>
          <Field label="Rótulo (só no painel)"><input value={form.titulo} maxLength={80} onChange={(e) => setForm({ ...form, titulo: e.target.value })} placeholder="Ex.: Segunda do Anúncio" className={`${inputClass} w-full`} /></Field>
        </div>

        {!sequencia ? (
          <CamposDoBloco b={form.blocos[0]} mudar={(m) => mudarBloco(0, m)} onDividir={() => dividir(0)} />
        ) : (
          <>
            <p className="text-xs leading-5 text-[var(--muted-foreground)]">
              Os blocos saem em ordem, {INTERVALO_SEQUENCIA_MS / 1000} segundos um depois do outro, a partir do horário marcado.
            </p>
            {form.blocos.map((b, i) => (
              <div key={b.chave} className="space-y-3 rounded-2xl p-4" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)", boxShadow: "inset 0 0 0 1px color-mix(in srgb, var(--text-title) 10%, transparent)" }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--text-title)]">Bloco {i + 1}</span>
                  <div className="flex gap-1">
                    <Botao variante="fantasma" tamanho="icone" aria-label={`Subir bloco ${i + 1}`} disabled={i === 0} icone={<ArrowUp size={14} />} onClick={() => mover(i, -1)} />
                    <Botao variante="fantasma" tamanho="icone" aria-label={`Descer bloco ${i + 1}`} disabled={i === form.blocos.length - 1} icone={<ArrowDown size={14} />} onClick={() => mover(i, 1)} />
                    <Botao variante="fantasma" tamanho="icone" aria-label={`Remover bloco ${i + 1}`} disabled={form.blocos.length === 1} icone={<Trash2 size={14} />} onClick={() => setForm({ ...form, blocos: form.blocos.filter((_, j) => j !== i) })} />
                  </div>
                </div>
                <CamposDoBloco compacto b={b} mudar={(m) => mudarBloco(i, m)} onDividir={() => dividir(i)} />
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {TIPOS.map((t) => (
                <Botao key={t.id} className="w-full" icone={<Plus size={13} />} disabled={form.blocos.length >= MAX_BLOCOS} onClick={() => adicionar(t.id)}>{t.rotulo}</Botao>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="md:sticky md:top-0 md:self-start">
        <p className="mb-2 text-xs font-semibold text-[var(--text-title)]">Prévia{sequencia ? ` · ${form.blocos.length} blocos` : ""}</p>
        <PreviaGrupo f={form} grupo={grupo} />
      </div>
    </div>
  );
}
