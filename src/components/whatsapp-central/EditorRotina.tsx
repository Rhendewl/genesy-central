"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, Link2, Plus, Save, Search, Trash2, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { AdminModal, Field, inputClass } from "@/components/membros/admin/shared";
import { SearchPicker } from "@/components/ui/SearchPicker";
import { TimeInput } from "@/components/ui/TimeInput";
import { dividirEmBlocos, type TipoPost } from "@/lib/whatsapp-grupo/rules";
import { INTERVALOS, MAX_BLOCOS_ROTINA, TIPOS_ROTINA, aplicarVariaveis, descreverIntervalo, descreverQuando, proximaExecucao, type BlocoRotina, type Destino, type Frequencia, type Rotina } from "@/lib/whatsapp-rotinas/rules";
import { waApi } from "./api";
import { CamposDoBloco, PreviaBloco, blocoVazio, corpoDoBloco, type Bloco } from "./EditorPostagem";
import { Etiqueta, VERDE } from "./pecas";

export interface GrupoDisponivel { jid: string; nome: string; so_admins: boolean; participantes: number | null }

interface Rascunho {
  nome: string;
  frequencia: Frequencia;
  dias_semana: number[];
  dia_mes: number;
  hora: string;
  intervalo_seg: number;
  destinos: Destino[];
  blocos: Bloco[];
  ativa: boolean;
}

const DIAS = ["D", "S", "T", "Q", "Q", "S", "S"];
const DIAS_NOME = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

const blocoDe = (b: BlocoRotina): Bloco => ({
  ...blocoVazio(b.tipo, b.texto), imagem_url: b.imagem_url ?? "", opcoes: b.enquete_opcoes?.length ? b.enquete_opcoes : ["", ""], multipla: b.enquete_multipla,
});

function inicial(r: Rotina | null): Rascunho {
  if (!r) return { nome: "", frequencia: "semanal", dias_semana: [1], dia_mes: 1, hora: "09:00", intervalo_seg: 4, destinos: [], blocos: [blocoVazio()], ativa: true };
  return {
    nome: r.nome, frequencia: r.frequencia, dias_semana: r.dias_semana, dia_mes: r.dia_mes ?? 1, hora: hhmm(r.hora_min), intervalo_seg: r.intervalo_seg,
    destinos: r.destinos, blocos: r.blocos.length ? r.blocos.map(blocoDe) : [blocoVazio()], ativa: r.ativa,
  };
}

const normalizar = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function EditorRotina({ aberto, rotina, grupos, carregandoGrupos, onFechar, onSalvo }: {
  aberto: boolean;
  rotina: Rotina | null;
  grupos: GrupoDisponivel[];
  carregandoGrupos: boolean;
  onFechar: () => void;
  onSalvo: (r: Rotina) => void;
}) {
  const [r, setR] = useState<Rascunho>(() => inicial(rotina));
  const [busca, setBusca] = useState("");
  const [salvando, setSalvando] = useState(false);
  useEffect(() => { if (aberto) { setR(inicial(rotina)); setBusca(""); } }, [aberto, rotina]);

  const usaLink = r.blocos.some((b) => b.texto.includes("{link}"));
  const quando = useMemo(() => {
    const [h, m] = r.hora.split(":").map(Number);
    const base = { frequencia: r.frequencia, dias_semana: r.dias_semana, dia_mes: r.dia_mes, hora_min: (h || 0) * 60 + (m || 0) };
    return { texto: descreverQuando(base), proxima: proximaExecucao(base, new Date()) };
  }, [r.frequencia, r.dias_semana, r.dia_mes, r.hora]);

  const marcados = useMemo(() => new Set(r.destinos.map((d) => d.jid)), [r.destinos]);
  const listaGrupos = useMemo(() => {
    // Grupos escolhidos antes e que já não estão na conta continuam na lista, para não sumirem da rotina.
    const conhecidos = new Set(grupos.map((g) => g.jid));
    const extras: GrupoDisponivel[] = r.destinos.filter((d) => !conhecidos.has(d.jid)).map((d) => ({ jid: d.jid, nome: d.nome, so_admins: false, participantes: null }));
    const todos = [...grupos, ...extras];
    const termo = normalizar(busca.trim());
    const filtrados = termo ? todos.filter((g) => normalizar(g.nome).includes(termo)) : todos;
    return [...filtrados].sort((a, b) => Number(marcados.has(b.jid)) - Number(marcados.has(a.jid)) || a.nome.localeCompare(b.nome, "pt-BR"));
  }, [grupos, r.destinos, busca, marcados]);

  function alternarGrupo(g: GrupoDisponivel) {
    setR((a) => marcados.has(g.jid)
      ? { ...a, destinos: a.destinos.filter((d) => d.jid !== g.jid) }
      : { ...a, destinos: [...a.destinos, { jid: g.jid, nome: g.nome, link: "" }] });
  }
  const mudarLink = (jid: string, link: string) => setR((a) => ({ ...a, destinos: a.destinos.map((d) => (d.jid === jid ? { ...d, link } : d)) }));

  const mudarBloco = (i: number, m: Partial<Bloco>) => setR((a) => ({ ...a, blocos: a.blocos.map((b, j) => (j === i ? { ...b, ...m } : b)) }));
  const mover = (i: number, d: -1 | 1) => setR((a) => {
    const blocos = [...a.blocos];
    const j = i + d;
    if (j < 0 || j >= blocos.length) return a;
    [blocos[i], blocos[j]] = [blocos[j], blocos[i]];
    return { ...a, blocos };
  });
  const dividir = (i: number) => setR((a) => {
    const partes = dividirEmBlocos(a.blocos[i].texto).map((t) => blocoVazio("texto", t));
    return { ...a, blocos: [...a.blocos.slice(0, i), ...partes, ...a.blocos.slice(i + 1)].slice(0, MAX_BLOCOS_ROTINA) };
  });

  async function salvar() {
    setSalvando(true);
    try {
      const corpo = {
        nome: r.nome, frequencia: r.frequencia, dias_semana: r.dias_semana, dia_mes: r.dia_mes, hora: r.hora, intervalo_seg: r.intervalo_seg,
        destinos: r.destinos, blocos: r.blocos.map(corpoDoBloco), ativa: r.ativa,
      };
      const res = rotina
        ? await waApi<{ rotina: Rotina }>(`/rotinas/${rotina.id}`, "PUT", corpo)
        : await waApi<{ rotina: Rotina }>("/rotinas", "POST", corpo);
      toast.success(rotina ? "Rotina salva" : "Rotina criada");
      onSalvo(res.rotina);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  const exemplo: Destino = r.destinos[0] ?? { jid: "", nome: "Nome do grupo", link: "https://genesycompany.com/analise-comercial/exemplo" };
  const previa = (b: Bloco): Bloco => ({ ...b, texto: aplicarVariaveis(b.texto, exemplo, new Date()) });

  return (
    <AdminModal
      open={aberto}
      onClose={onFechar}
      width="max-w-5xl"
      title={rotina ? "Editar rotina" : "Nova rotina"}
      subtitle="Uma mensagem que sai sozinha, de tempos em tempos, para os grupos que você escolher."
      footer={
        <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[var(--muted-foreground)]">
            {quando.texto}{r.destinos.length > 1 ? ` · ${descreverIntervalo(r.intervalo_seg)}` : ""}{quando.proxima && r.ativa ? ` · próxima: ${quando.proxima.toLocaleString("pt-BR", { timeZone: "America/Fortaleza", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Botao className="w-full justify-center sm:w-auto" onClick={onFechar}>Cancelar</Botao>
            <Botao variante="primario" className="w-full justify-center sm:w-auto" icone={<Save size={14} />} carregando={salvando} onClick={salvar}>{rotina ? "Salvar rotina" : "Criar rotina"}</Botao>
          </div>
        </div>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Field label="Nome da rotina" hint="Só para você identificar. Não aparece no grupo.">
            <input value={r.nome} maxLength={120} onChange={(e) => setR({ ...r, nome: e.target.value })} placeholder="Ex.: Link da análise comercial" className={`${inputClass} w-full`} />
          </Field>

          <section className="space-y-3">
            <p className="text-sm font-semibold text-[var(--text-title)]">Quando sai</p>
            <div className="lc-capsula inline-flex w-full gap-1 rounded-full p-1">
              {([["semanal", "Toda semana"], ["diaria", "Todo dia"], ["mensal", "Todo mês"]] as const).map(([id, rotulo]) => (
                <button key={id} type="button" onClick={() => setR({ ...r, frequencia: id })}
                  className={`h-9 flex-1 rounded-full text-xs font-semibold ${r.frequencia === id ? "lc-selecao text-[var(--text-title)]" : "text-[var(--muted-foreground)]"}`}>{rotulo}</button>
              ))}
            </div>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px]">
              {r.frequencia === "semanal" && (
                <Field label="Dias da semana">
                  <div className="flex flex-wrap gap-1.5">
                    {DIAS.map((d, i) => {
                      const on = r.dias_semana.includes(i);
                      return (
                        <button key={i} type="button" aria-label={DIAS_NOME[i]} aria-pressed={on}
                          onClick={() => setR({ ...r, dias_semana: on ? r.dias_semana.filter((x) => x !== i) : [...r.dias_semana, i].sort() })}
                          className="grid h-10 w-10 place-items-center rounded-full text-sm font-semibold transition"
                          style={on ? { background: "rgba(37,211,102,.16)", color: "var(--text-title)", boxShadow: "inset 0 0 0 1px rgba(37,211,102,.5)" } : { background: "color-mix(in srgb, var(--text-title) 6%, transparent)", color: "var(--muted-foreground)" }}>
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </Field>
              )}
              {r.frequencia === "mensal" && (
                <Field label="Dia do mês" hint="Mês mais curto que o dia escolhido usa o último dia.">
                  <SearchPicker aria-label="Dia do mês" value={String(r.dia_mes)} onChange={(v) => setR({ ...r, dia_mes: Number(v) })} items={Array.from({ length: 31 }, (_, i) => ({ id: String(i + 1), label: `Dia ${i + 1}` }))} />
                </Field>
              )}
              {r.frequencia === "diaria" && <p className="self-end pb-2 text-xs text-[var(--muted-foreground)]">Sai todos os dias, inclusive fim de semana.</p>}
              <Field label="Horário (Fortaleza)">
                <TimeInput aria-label="Horário" value={r.hora} onChange={(v) => setR({ ...r, hora: v })} minuteStep={5} className={`${inputClass} w-full`} />
              </Field>
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[var(--text-title)]">Para quais grupos</p>
              {r.destinos.length > 0 && <Etiqueta tom="verde"><UsersRound size={11} /> {r.destinos.length} grupo{r.destinos.length > 1 ? "s" : ""}</Etiqueta>}
            </div>
            <div className="relative">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder={carregandoGrupos ? "Buscando os grupos do seu WhatsApp…" : `Buscar entre ${grupos.length} grupos`} className={`${inputClass} w-full !pl-9`} />
            </div>
            <div className="max-h-72 space-y-1 overflow-y-auto rounded-2xl p-1.5" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
              {listaGrupos.map((g) => {
                const on = marcados.has(g.jid);
                const destino = r.destinos.find((d) => d.jid === g.jid);
                return (
                  <div key={g.jid} className={`rounded-xl transition-colors ${on ? "lc-selecao" : "hover:bg-[color-mix(in_srgb,var(--text-title)_6%,transparent)]"}`}>
                    <button type="button" aria-pressed={on} onClick={() => alternarGrupo(g)} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm">
                      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${on ? "border-emerald-400 bg-emerald-400 text-black" : "border-[var(--glass-border)]"}`}>{on && <Check size={13} strokeWidth={3} />}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[var(--text-title)]">{g.nome}</span>
                        <span className="block text-[11px] text-[var(--muted-foreground)]">{g.participantes != null ? `${g.participantes} participantes` : "Grupo"}{g.so_admins ? " · só admins enviam" : ""}</span>
                      </span>
                    </button>
                    {on && usaLink && destino && (
                      <div className="flex items-center gap-2 px-3 pb-2.5 pl-11">
                        <Link2 size={13} className="shrink-0 text-[var(--muted-foreground)]" />
                        <input value={destino.link} onChange={(e) => mudarLink(g.jid, e.target.value)} placeholder="https://… (vira {link} para este grupo)" className={`${inputClass} !h-9 w-full text-xs`} />
                      </div>
                    )}
                  </div>
                );
              })}
              {!listaGrupos.length && <p className="px-3 py-6 text-center text-xs text-[var(--muted-foreground)]">{carregandoGrupos ? "Carregando…" : busca ? "Nenhum grupo com esse nome." : "O número não está em nenhum grupo ainda."}</p>}
            </div>
            {r.destinos.length > 1 && (
              <Field label="Intervalo entre os grupos" hint="Um atrás do outro sai em segundos; com intervalo, cada grupo recebe no seu minuto.">
                <SearchPicker aria-label="Intervalo entre os grupos" value={String(r.intervalo_seg)} onChange={(v) => setR({ ...r, intervalo_seg: Number(v) })}
                  items={INTERVALOS.map((seg) => ({ id: String(seg), label: seg < 30 ? "Um atrás do outro (4 s)" : `${seg / 60} minuto${seg > 60 ? "s" : ""}` }))} />
              </Field>
            )}
            {usaLink && <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">A mensagem usa <code>{"{link}"}</code>: cada grupo marcado precisa do próprio link (ex.: o da análise comercial daquele cliente).</p>}
          </section>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[var(--text-title)]">Mensagem</p>
              <p className="text-[11px] text-[var(--muted-foreground)]">Variáveis: <code>{"{grupo}"}</code> nome do grupo · <code>{"{link}"}</code> link do grupo · <code>{"{data}"}</code> dia de hoje</p>
            </div>
            {r.blocos.map((b, i) => (
              <div key={b.chave} className="space-y-3 rounded-2xl p-3" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
                {r.blocos.length > 1 && (
                  <div className="flex items-center justify-between gap-2">
                    <Etiqueta>Bloco {i + 1} de {r.blocos.length}</Etiqueta>
                    <div className="flex gap-1">
                      <Botao variante="fantasma" tamanho="icone" aria-label="Subir bloco" disabled={i === 0} icone={<ArrowUp size={14} />} onClick={() => mover(i, -1)} />
                      <Botao variante="fantasma" tamanho="icone" aria-label="Descer bloco" disabled={i === r.blocos.length - 1} icone={<ArrowDown size={14} />} onClick={() => mover(i, 1)} />
                      <Botao variante="fantasma" tamanho="icone" aria-label="Remover bloco" icone={<Trash2 size={14} />} onClick={() => setR((a) => ({ ...a, blocos: a.blocos.filter((_, j) => j !== i) }))} />
                    </div>
                  </div>
                )}
                <CamposDoBloco b={b} mudar={(m) => mudarBloco(i, m)} onDividir={() => dividir(i)} compacto tipos={TIPOS_ROTINA as TipoPost[]} />
              </div>
            ))}
            {r.blocos.length < MAX_BLOCOS_ROTINA && (
              <Botao className="w-full justify-center sm:w-auto" icone={<Plus size={13} />} onClick={() => setR((a) => ({ ...a, blocos: [...a.blocos, blocoVazio()] }))}>Adicionar bloco</Botao>
            )}
          </section>
        </div>

        <div className="lg:sticky lg:top-0 lg:self-start">
          <p className="mb-2 text-xs font-semibold text-[var(--muted-foreground)]">Como chega no grupo{r.destinos[0] ? ` "${r.destinos[0].nome}"` : ""}</p>
          <div className="space-y-2 rounded-2xl p-3" style={{ background: "#0b141a" }}>
            {r.blocos.map((b) => <PreviaBloco key={b.chave} b={previa(b)} />)}
          </div>
          <p className="mt-3 text-[11px] leading-4 text-[var(--muted-foreground)]" style={{ color: r.ativa ? VERDE : undefined }}>
            {r.ativa ? "A rotina fica ligada ao salvar." : "A rotina fica pausada ao salvar."}
          </p>
        </div>
      </div>
    </AdminModal>
  );
}
