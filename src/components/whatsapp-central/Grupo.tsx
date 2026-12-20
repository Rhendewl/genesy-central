"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { BarChart3, CalendarDays, Check, ImageIcon, Loader2, MessageSquareText, Pencil, Plus, RefreshCw, Send, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { AdminModal, Field, inputClass, textareaClass } from "@/components/membros/admin/shared";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { Switch } from "@/components/ui/Switch";
import { MAX_TEXTO_GRUPO, type GrupoConfig, type GrupoPost, type TipoPost } from "@/lib/whatsapp-grupo/rules";
import { enviarArquivo, waApi } from "./api";
import { Cartao, Etiqueta, VERDE, Vazio, type Tom } from "./pecas";

const FUSO = "America/Fortaleza";
const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
const TIPOS: { id: TipoPost; rotulo: string; icone: typeof MessageSquareText }[] = [
  { id: "texto", rotulo: "Texto", icone: MessageSquareText },
  { id: "imagem", rotulo: "Imagem", icone: ImageIcon },
  { id: "enquete", rotulo: "Enquete", icone: BarChart3 },
  { id: "evento", rotulo: "Evento", icone: CalendarDays },
];
const STATUS: Record<string, { rotulo: string; tom: Tom }> = {
  rascunho: { rotulo: "Rascunho", tom: "neutro" },
  agendada: { rotulo: "Agendada", tom: "azul" },
  enviando: { rotulo: "Saindo agora", tom: "ambar" },
  enviada: { rotulo: "Enviada", tom: "verde" },
  falhou: { rotulo: "Falhou", tom: "vermelho" },
  cancelada: { rotulo: "Cancelada", tom: "neutro" },
};

// Fortaleza não tem horário de verão: o campo de data e hora do navegador é lido como -03:00.
const isoParaCampo = (iso: string | null | undefined) => {
  if (!iso) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
const campoParaIso = (v: string) => (v ? new Date(`${v}:00-03:00`).toISOString() : "");
const minParaHora = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const horaParaMin = (v: string) => {
  const [h, m] = v.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
const diaDe = (iso: string) => {
  const t = new Date(iso).toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "long", day: "2-digit", month: "2-digit" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const horaDe = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });

/** Negrito (*x*) e itálico (_x_) do WhatsApp na prévia. */
function Formatado({ texto }: { texto: string }) {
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

interface Rascunho {
  id: string | null;
  tipo: TipoPost;
  titulo: string;
  texto: string;
  imagem_url: string;
  opcoes: string[];
  multipla: boolean;
  evento_nome: string;
  evento_inicio: string;
  evento_fim: string;
  evento_link: string;
  evento_local: string;
  agendada_para: string;
}

const NOVO = (): Rascunho => {
  const amanha = new Date(Date.now() + 86_400_000);
  const campo = isoParaCampo(amanha.toISOString()).slice(0, 10);
  return { id: null, tipo: "texto", titulo: "", texto: "", imagem_url: "", opcoes: ["", ""], multipla: false, evento_nome: "", evento_inicio: "", evento_fim: "", evento_link: "", evento_local: "", agendada_para: `${campo}T08:00` };
};

const deRascunho = (p: GrupoPost): Rascunho => ({
  id: p.id, tipo: p.tipo, titulo: p.titulo, texto: p.texto, imagem_url: p.imagem_url ?? "",
  opcoes: p.enquete_opcoes?.length ? p.enquete_opcoes : ["", ""], multipla: p.enquete_multipla,
  evento_nome: p.evento_nome ?? "", evento_inicio: isoParaCampo(p.evento_inicio), evento_fim: isoParaCampo(p.evento_fim),
  evento_link: p.evento_link ?? "", evento_local: p.evento_local ?? "", agendada_para: isoParaCampo(p.agendada_para),
});

function PreviaGrupo({ f, grupo }: { f: Rascunho; grupo: string }) {
  return (
    <div className="rounded-2xl p-4" style={{ background: "#0b141a" }}>
      <p className="mb-2 truncate text-[11px] font-semibold text-[#8696a0]">{grupo}</p>
      <div className="max-w-[300px] rounded-[4px_12px_12px_12px] px-3 py-2.5 text-[13px] leading-[1.45] text-[#e9edef]" style={{ background: "#1f2c34" }}>
        {f.tipo === "imagem" && (f.imagem_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={f.imagem_url} alt="" className="mb-2 max-h-52 w-full rounded-lg object-cover" />
        ) : <div className="mb-2 flex h-28 items-center justify-center rounded-lg text-xs text-[#8696a0]" style={{ background: "#17232b" }}>Imagem</div>)}
        {f.tipo === "enquete" ? (
          <div className="space-y-2">
            <p className="font-semibold">{f.texto || <span className="opacity-50">Pergunta da enquete</span>}</p>
            <p className="text-[11px] text-[#8696a0]">{f.multipla ? "Selecione uma ou mais opções" : "Selecione uma opção"}</p>
            {f.opcoes.filter((o) => o.trim()).map((o, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className={`h-4 w-4 shrink-0 border border-[#8696a0] ${f.multipla ? "rounded" : "rounded-full"}`} />
                <span className="min-w-0 flex-1 break-words">{o}</span>
              </div>
            ))}
          </div>
        ) : f.tipo === "evento" ? (
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[#25d366]"><CalendarDays size={15} /><span className="text-[11px] font-semibold uppercase tracking-wide">Evento</span></div>
            <p className="font-semibold">{f.evento_nome || <span className="opacity-50">Nome do evento</span>}</p>
            {f.evento_inicio && <p className="text-[12px] text-[#8696a0]">{new Date(campoParaIso(f.evento_inicio)).toLocaleString("pt-BR", { timeZone: FUSO, weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</p>}
            {f.texto && <p className="whitespace-pre-wrap break-words"><Formatado texto={f.texto} /></p>}
            {f.evento_link && <p className="truncate text-[#53bdeb]">{f.evento_link}</p>}
          </div>
        ) : (
          <p className="whitespace-pre-wrap break-words">{f.texto ? <Formatado texto={f.texto} /> : <span className="opacity-50">A mensagem aparece aqui</span>}</p>
        )}
      </div>
    </div>
  );
}

function Linha({ titulo, texto, children }: { titulo: string; texto?: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-[var(--text-title)]">{titulo}</p>
        {texto && <p className="mt-0.5 text-xs leading-5 text-[var(--muted-foreground)]">{texto}</p>}
      </div>
      <div className="shrink-0 pt-0.5">{children}</div>
    </div>
  );
}

export function Grupo() {
  const [config, setConfig] = useState<GrupoConfig | null>(null);
  const [posts, setPosts] = useState<GrupoPost[]>([]);
  const [astra, setAstra] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"proximas" | "enviadas" | "todas">("proximas");
  const [form, setForm] = useState<Rascunho | null>(null);
  const [excluir, setExcluir] = useState<GrupoPost | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [escolher, setEscolher] = useState<{ jid: string; nome: string; so_admins: boolean; participantes: number | null }[] | null>(null);
  const [carregandoGrupos, setCarregandoGrupos] = useState(false);
  const [sala, setSala] = useState<Partial<GrupoConfig>>({});
  const [boas, setBoas] = useState<Partial<GrupoConfig>>({});
  const [subindo, setSubindo] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  const carregar = useCallback(async () => {
    try {
      const j = await waApi<{ config: GrupoConfig; posts: GrupoPost[]; astracalls: boolean }>("/grupo");
      setConfig(j.config);
      setPosts(j.posts);
      setAstra(j.astracalls);
      setSala({ sala_ativa: j.config.sala_ativa, sala_dia: j.config.sala_dia, sala_inicio_min: j.config.sala_inicio_min, sala_fim_min: j.config.sala_fim_min, sala_msg_abrir: j.config.sala_msg_abrir, sala_msg_fechar: j.config.sala_msg_fechar });
      setBoas({ boas_vindas_ativa: j.config.boas_vindas_ativa, boas_vindas_hora: j.config.boas_vindas_hora, boas_vindas_texto: j.config.boas_vindas_texto });
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  async function executar(acao: () => Promise<void>) {
    setOcupado(true);
    try {
      await acao();
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    } finally {
      setOcupado(false);
    }
  }

  const salvarConfig = (campos: Partial<GrupoConfig>, ok: string) =>
    executar(async () => {
      await waApi("/grupo", "PUT", campos);
      toast.success(ok);
    });

  async function abrirGrupos() {
    setCarregandoGrupos(true);
    try {
      const j = await waApi<{ grupos: NonNullable<typeof escolher> }>("/grupo/grupos");
      setEscolher(j.grupos);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível listar os grupos");
    } finally {
      setCarregandoGrupos(false);
    }
  }

  async function anexar(file: File | undefined) {
    if (!file || !form) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Escolha uma imagem (JPG, PNG ou WebP).");
      return;
    }
    setSubindo(true);
    try {
      const m = await enviarArquivo(file);
      setForm((f) => (f ? { ...f, imagem_url: String(m.midia_url) } : f));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível anexar");
    } finally {
      setSubindo(false);
      if (arquivo.current) arquivo.current.value = "";
    }
  }

  const salvarPost = (status: "rascunho" | "agendada") =>
    executar(async () => {
      if (!form) return;
      const corpo = {
        tipo: form.tipo, titulo: form.titulo, texto: form.texto, imagem_url: form.imagem_url,
        enquete_opcoes: form.opcoes, enquete_multipla: form.multipla,
        evento_nome: form.evento_nome, evento_inicio: campoParaIso(form.evento_inicio), evento_fim: campoParaIso(form.evento_fim),
        evento_link: form.evento_link, evento_local: form.evento_local,
        agendada_para: campoParaIso(form.agendada_para), status,
      };
      if (form.id) {
        await waApi(`/grupo/posts/${form.id}`, "PUT", corpo);
        if (status === "agendada") await waApi(`/grupo/posts/${form.id}`, "PATCH", { acao: "agendar" });
      } else {
        await waApi("/grupo/posts", "POST", corpo);
      }
      setForm(null);
      toast.success(status === "rascunho" ? "Salvo em rascunho" : "Postagem agendada");
    });

  const acaoPost = (p: GrupoPost, acao: string, ok: string) =>
    executar(async () => {
      await waApi(`/grupo/posts/${p.id}`, "PATCH", { acao });
      toast.success(ok);
    });

  if (erro) return <Vazio titulo="Não foi possível abrir o grupo" texto={erro} acao={<Botao icone={<RefreshCw size={13} />} onClick={() => void carregar()}>Tentar de novo</Botao>} />;
  if (!config) return <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div>;

  const agora = Date.now();
  const visiveis = posts.filter((p) =>
    filtro === "proximas" ? ["rascunho", "agendada", "enviando", "falhou"].includes(p.status)
    : filtro === "enviadas" ? p.status === "enviada"
    : true,
  );
  const ordenados = filtro === "enviadas" ? [...visiveis].reverse() : visiveis;
  const dias: { dia: string; itens: GrupoPost[] }[] = [];
  for (const p of ordenados) {
    const d = diaDe(p.agendada_para);
    const ultimo = dias[dias.length - 1];
    if (ultimo?.dia === d) ultimo.itens.push(p);
    else dias.push({ dia: d, itens: [p] });
  }
  const proximaAgendada = posts.find((p) => p.status === "agendada" && new Date(p.agendada_para).getTime() >= agora - 60_000);
  const nomeGrupo = config.grupo_nome ?? "Grupo";

  return (
    <div className="space-y-4">
      {!astra && (
        <Cartao cor="#f59e0b" className="p-4 text-sm text-[var(--text-title)]">
          O AstraCalls não está configurado no servidor (ASTRACALLS_URL, ASTRACALLS_API_KEY e ASTRACALLS_SESSION_ID). Sem ele, nada sai para o grupo.
        </Cartao>
      )}

      <Cartao cor={VERDE} brilho={0.2} className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl" style={{ background: "rgba(37,211,102,.14)", color: VERDE }}><Users size={20} /></span>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-[var(--text-title)]">{config.grupo_nome ?? "Nenhum grupo escolhido"}</p>
              <p className="text-xs text-[var(--muted-foreground)]">
                {config.grupo_jid ? (proximaAgendada ? `Próxima postagem: ${diaDe(proximaAgendada.agendada_para).toLowerCase()}, ${horaDe(proximaAgendada.agendada_para)}` : "Nenhuma postagem agendada") : "Adicione o número do AstraCalls ao grupo como administrador e escolha o grupo aqui."}
              </p>
            </div>
          </div>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {config.ultimo_erro && <Etiqueta tom="vermelho" className="max-w-[320px] whitespace-normal">{config.ultimo_erro}</Etiqueta>}
            <Botao className="w-full sm:w-auto" carregando={carregandoGrupos} icone={<Users size={13} />} onClick={() => void abrirGrupos()}>{config.grupo_jid ? "Trocar grupo" : "Escolher grupo"}</Botao>
          </div>
        </div>
        <div className="rounded-2xl p-4" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
          <Linha titulo="Envio ligado" texto={config.ativo ? "As postagens agendadas saem sozinhas, uma por minuto no máximo." : "Desligado: nada sai para o grupo. Agende à vontade e ligue quando quiser começar."}>
            <Switch checked={config.ativo} label="Envio ligado" onChange={(v) => {
              if (v && !config.grupo_jid) {
                toast.error("Escolha o grupo antes de ligar o envio.");
                return;
              }
              void salvarConfig({ ativo: v }, v ? "Envio ligado" : "Envio desligado");
            }} />
          </Linha>
        </div>
      </Cartao>

      <div className="grid gap-4 lg:grid-cols-2">
        <Cartao cor="#38bdf8" brilho={0.16} className="space-y-4 p-5">
          <Linha titulo="Sala aberta" texto="No dia e horário escolhidos, todos podem escrever no grupo. Fora disso, só administradores. Abre e fecha sozinha, com aviso.">
            <Switch checked={Boolean(sala.sala_ativa)} label="Sala aberta" onChange={(v) => setSala({ ...sala, sala_ativa: v })} />
          </Linha>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Dia">
              <select value={sala.sala_dia ?? 4} onChange={(e) => setSala({ ...sala, sala_dia: Number(e.target.value) })} className={`${inputClass} w-full`}>
                {DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}
              </select>
            </Field>
            <Field label="Abre"><input type="time" value={minParaHora(sala.sala_inicio_min ?? 1140)} onChange={(e) => setSala({ ...sala, sala_inicio_min: horaParaMin(e.target.value) })} className={`${inputClass} w-full`} /></Field>
            <Field label="Fecha"><input type="time" value={minParaHora(sala.sala_fim_min ?? 1200)} onChange={(e) => setSala({ ...sala, sala_fim_min: horaParaMin(e.target.value) || 1440 })} className={`${inputClass} w-full`} /></Field>
          </div>
          <Field label="Mensagem ao abrir" hint="{inicio} e {fim} viram os horários. Vazio: abre sem mensagem.">
            <textarea value={sala.sala_msg_abrir ?? ""} onChange={(e) => setSala({ ...sala, sala_msg_abrir: e.target.value })} rows={3} className={`${textareaClass} w-full`} style={{ minHeight: 92 }} />
          </Field>
          <Field label="Mensagem ao fechar">
            <textarea value={sala.sala_msg_fechar ?? ""} onChange={(e) => setSala({ ...sala, sala_msg_fechar: e.target.value })} rows={2} className={`${textareaClass} w-full`} style={{ minHeight: 70 }} />
          </Field>
          <div className="flex justify-end"><Botao className="w-full sm:w-auto" variante="sucesso" tamanho="md" carregando={ocupado} onClick={() => void salvarConfig(sala, "Sala aberta salva")}>Salvar sala aberta</Botao></div>
        </Cartao>

        <Cartao cor="#a78bfa" brilho={0.16} className="space-y-4 p-5">
          <Linha titulo="Boas-vindas em lote" texto="Uma vez por dia, a partir da hora escolhida, uma mensagem marca quem entrou desde a véspera. No primeiro dia ela só registra quem já está no grupo.">
            <Switch checked={Boolean(boas.boas_vindas_ativa)} label="Boas-vindas" onChange={(v) => setBoas({ ...boas, boas_vindas_ativa: v })} />
          </Linha>
          <Field label="A partir de">
            <select value={boas.boas_vindas_hora ?? 10} onChange={(e) => setBoas({ ...boas, boas_vindas_hora: Number(e.target.value) })} className={`${inputClass} w-full sm:w-40`}>
              {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{`${h}h`}</option>)}
            </select>
          </Field>
          <Field label="Mensagem" hint="{mencoes} vira o @ de cada pessoa nova.">
            <textarea value={boas.boas_vindas_texto ?? ""} onChange={(e) => setBoas({ ...boas, boas_vindas_texto: e.target.value.slice(0, MAX_TEXTO_GRUPO) })} rows={7} className={`${textareaClass} w-full`} style={{ minHeight: 188 }} />
          </Field>
          <div className="flex justify-end"><Botao className="w-full sm:w-auto" variante="sucesso" tamanho="md" carregando={ocupado} onClick={() => void salvarConfig(boas, "Boas-vindas salvas")}>Salvar boas-vindas</Botao></div>
        </Cartao>
      </div>

      <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-3 gap-2 sm:flex">
          <Botao tamanho="md" variante={filtro === "proximas" ? "sucesso" : "vidro"} onClick={() => setFiltro("proximas")}>Próximas</Botao>
          <Botao tamanho="md" variante={filtro === "enviadas" ? "sucesso" : "vidro"} onClick={() => setFiltro("enviadas")}>Enviadas</Botao>
          <Botao tamanho="md" variante={filtro === "todas" ? "sucesso" : "vidro"} onClick={() => setFiltro("todas")}>Todas</Botao>
        </div>
        <Botao className="w-full sm:w-auto" variante="sucesso" tamanho="md" icone={<Plus size={15} />} onClick={() => setForm(NOVO())}>Nova postagem</Botao>
      </div>

      {dias.length === 0 ? (
        <Vazio
          titulo={filtro === "enviadas" ? "Nada enviado ainda" : "Agenda vazia"}
          texto={filtro === "enviadas" ? "As postagens aparecem aqui depois que saem." : "Crie uma postagem aqui ou peça ao Claude para agendar o mês pelo conector da Genesy."}
          acao={filtro !== "enviadas" ? <Botao variante="sucesso" icone={<Plus size={13} />} onClick={() => setForm(NOVO())}>Nova postagem</Botao> : undefined}
        />
      ) : (
        <div className="space-y-5">
          {dias.map((d) => (
            <section key={d.dia} className="space-y-2">
              <p className="px-1 text-xs font-semibold text-[var(--muted-foreground)]">{d.dia}</p>
              {d.itens.map((p) => {
                const tipo = TIPOS.find((t) => t.id === p.tipo) ?? TIPOS[0];
                const st = STATUS[p.status] ?? STATUS.rascunho;
                const pendente = ["rascunho", "agendada", "falhou", "cancelada"].includes(p.status);
                const resumo = p.tipo === "evento" ? p.evento_nome ?? "" : p.texto;
                return (
                  <Cartao key={p.id} cor={p.status === "falhou" ? "#ef4444" : p.status === "enviada" ? VERDE : "#94a3b8"} brilho={0.08} className="p-4">
                    <div className="flex flex-wrap items-start gap-3">
                      <span className="w-12 shrink-0 pt-0.5 text-sm font-semibold tabular-nums text-[var(--text-title)]">{horaDe(p.agendada_para)}</span>
                      <div className="min-w-0 flex-1 basis-60 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Etiqueta><tipo.icone size={11} />{tipo.rotulo}</Etiqueta>
                          <Etiqueta tom={st.tom}>{st.rotulo}</Etiqueta>
                          {p.origem === "claude" && <Etiqueta tom="azul">Claude</Etiqueta>}
                          {p.titulo && <span className="text-xs font-semibold text-[var(--text-title)]">{p.titulo}</span>}
                        </div>
                        <p className="line-clamp-2 whitespace-pre-line text-xs leading-5 text-[var(--muted-foreground)]">{resumo}</p>
                        {p.erro && <p className="text-[11px] text-red-400">{p.erro}</p>}
                      </div>
                      <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:justify-end">
                        {pendente && <Botao className="w-full sm:w-auto" icone={<Pencil size={13} />} onClick={() => setForm(deRascunho(p))}>Editar</Botao>}
                        {(p.status === "rascunho" || p.status === "falhou" || p.status === "cancelada") && <Botao className="w-full sm:w-auto" variante="sucesso" icone={<Check size={13} />} disabled={ocupado} onClick={() => void acaoPost(p, "agendar", "Agendada")}>Agendar</Botao>}
                        {pendente && p.status !== "cancelada" && <Botao className="w-full sm:w-auto" icone={<Send size={13} />} disabled={ocupado || !config.ativo} title={config.ativo ? undefined : "Ligue o envio do grupo primeiro"} onClick={() => void acaoPost(p, "enviar_agora", "Sai no próximo minuto")}>Enviar agora</Botao>}
                        {p.status === "agendada" && <Botao className="w-full sm:w-auto" icone={<X size={13} />} disabled={ocupado} onClick={() => void acaoPost(p, "cancelar", "Cancelada")}>Cancelar</Botao>}
                        {p.status !== "enviando" && <Botao className="w-full sm:w-auto" variante="perigo" aria-label="Excluir postagem" icone={<Trash2 size={13} />} onClick={() => setExcluir(p)}><span className="sm:hidden">Excluir</span></Botao>}
                      </div>
                    </div>
                  </Cartao>
                );
              })}
            </section>
          ))}
        </div>
      )}

      <AdminModal
        open={Boolean(form)}
        title={form?.id ? "Editar postagem" : "Nova postagem"}
        subtitle={`Sai em ${nomeGrupo} na data marcada, pelo número do AstraCalls`}
        onClose={() => setForm(null)}
        width="max-w-4xl"
        footer={
          <>
            <Botao className="flex-1 sm:flex-none" tamanho="md" disabled={ocupado} onClick={() => void salvarPost("rascunho")}>Salvar rascunho</Botao>
            <Botao className="flex-1 sm:flex-none" variante="sucesso" tamanho="md" icone={<Check size={14} />} carregando={ocupado} onClick={() => void salvarPost("agendada")}>Agendar</Botao>
          </>
        }
      >
        {form && (
          <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_300px]">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {TIPOS.map((t) => (
                  <button key={t.id} type="button" onClick={() => setForm({ ...form, tipo: t.id })} aria-pressed={form.tipo === t.id}
                    className="inline-flex h-10 items-center justify-center gap-2 rounded-full text-[13px] font-semibold transition"
                    style={form.tipo === t.id ? { background: "rgba(37,211,102,.16)", color: "var(--text-title)", boxShadow: "inset 0 0 0 1px rgba(37,211,102,.5)" } : { background: "color-mix(in srgb, var(--text-title) 6%, transparent)", color: "var(--muted-foreground)" }}>
                    <t.icone size={15} style={form.tipo === t.id ? { color: VERDE } : undefined} />{t.rotulo}
                  </button>
                ))}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Sai em"><input type="datetime-local" value={form.agendada_para} onChange={(e) => setForm({ ...form, agendada_para: e.target.value })} className={`${inputClass} w-full`} /></Field>
                <Field label="Rótulo (só no painel)"><input value={form.titulo} maxLength={80} onChange={(e) => setForm({ ...form, titulo: e.target.value })} placeholder="Ex.: Segunda do Anúncio" className={`${inputClass} w-full`} /></Field>
              </div>

              {form.tipo === "imagem" && (
                <Field label="Imagem">
                  <div className="flex flex-wrap items-center gap-2">
                    <Botao carregando={subindo} icone={<ImageIcon size={13} />} onClick={() => arquivo.current?.click()}>{form.imagem_url ? "Trocar imagem" : "Escolher imagem"}</Botao>
                    {form.imagem_url && <Etiqueta tom="verde">Imagem anexada</Etiqueta>}
                    <input ref={arquivo} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => void anexar(e.target.files?.[0])} />
                  </div>
                </Field>
              )}

              {form.tipo === "evento" && (
                <>
                  <Field label="Nome do evento"><input value={form.evento_nome} maxLength={120} onChange={(e) => setForm({ ...form, evento_nome: e.target.value })} placeholder="Ex.: Aula ao vivo: do lead à visita" className={`${inputClass} w-full`} /></Field>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Começa"><input type="datetime-local" value={form.evento_inicio} onChange={(e) => setForm({ ...form, evento_inicio: e.target.value })} className={`${inputClass} w-full`} /></Field>
                    <Field label="Termina (opcional)"><input type="datetime-local" value={form.evento_fim} onChange={(e) => setForm({ ...form, evento_fim: e.target.value })} className={`${inputClass} w-full`} /></Field>
                  </div>
                  <Field label="Link da chamada (opcional)"><input value={form.evento_link} onChange={(e) => setForm({ ...form, evento_link: e.target.value })} placeholder="https://meet.google.com/…" className={`${inputClass} w-full`} /></Field>
                </>
              )}

              <Field
                label={form.tipo === "enquete" ? "Pergunta" : form.tipo === "imagem" ? "Legenda" : form.tipo === "evento" ? "Descrição (opcional)" : "Mensagem"}
                hint={form.tipo === "enquete" ? "Até 255 caracteres." : "*negrito*, _itálico_ e ~tachado~ funcionam como no WhatsApp."}
              >
                <textarea value={form.texto} onChange={(e) => setForm({ ...form, texto: e.target.value.slice(0, form.tipo === "enquete" ? 255 : MAX_TEXTO_GRUPO) })} rows={form.tipo === "enquete" ? 2 : 9} className={`${textareaClass} w-full`} style={{ minHeight: form.tipo === "enquete" ? 70 : 236 }} />
                <span className="mt-1 block text-right text-[11px] tabular-nums text-[var(--muted-foreground)]">{form.texto.length}/{form.tipo === "enquete" ? 255 : MAX_TEXTO_GRUPO}</span>
              </Field>

              {form.tipo === "enquete" && (
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-[var(--text-title)]">Opções</span>
                  {form.opcoes.map((o, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input value={o} maxLength={100} onChange={(e) => setForm({ ...form, opcoes: form.opcoes.map((x, j) => (j === i ? e.target.value : x)) })} placeholder={`Opção ${i + 1}`} className={`${inputClass} w-full`} />
                      {form.opcoes.length > 2 && <Botao variante="fantasma" tamanho="icone" aria-label={`Remover opção ${i + 1}`} icone={<X size={14} />} onClick={() => setForm({ ...form, opcoes: form.opcoes.filter((_, j) => j !== i) })} />}
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {form.opcoes.length < 12 && <Botao variante="fantasma" icone={<Plus size={13} />} onClick={() => setForm({ ...form, opcoes: [...form.opcoes, ""] })}>Adicionar opção</Botao>}
                    <label className="flex items-center gap-2 text-xs text-[var(--text-title)]">
                      <Switch checked={form.multipla} label="Várias respostas" onChange={(v) => setForm({ ...form, multipla: v })} />
                      Permitir várias respostas
                    </label>
                  </div>
                </div>
              )}
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-[var(--text-title)]">Prévia</p>
              <PreviaGrupo f={form} grupo={nomeGrupo} />
            </div>
          </div>
        )}
      </AdminModal>

      <AdminModal open={Boolean(escolher)} title="Escolher o grupo" subtitle="Grupos em que o número do AstraCalls está. Ele precisa ser administrador para postar e abrir a sala." onClose={() => setEscolher(null)} width="max-w-lg">
        {escolher && (escolher.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--muted-foreground)]">O número do AstraCalls não está em nenhum grupo. Adicione-o ao grupo pelo seu celular e tente de novo.</p>
        ) : (
          <div className="space-y-1.5">
            {escolher.map((g) => (
              <button key={g.jid} type="button" disabled={ocupado} onClick={() => { setEscolher(null); void salvarConfig({ grupo_jid: g.jid, grupo_nome: g.nome }, `Grupo "${g.nome}" escolhido`); }}
                className="flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition hover:bg-[var(--hover)]"
                style={g.jid === config.grupo_jid ? { boxShadow: "inset 0 0 0 1px rgba(37,211,102,.5)" } : undefined}>
                <Users size={16} className="shrink-0 text-[var(--muted-foreground)]" />
                <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text-title)]">{g.nome}</span>
                {g.participantes != null && <span className="text-xs tabular-nums text-[var(--muted-foreground)]">{g.participantes} pessoas</span>}
                {g.jid === config.grupo_jid && <Check size={15} style={{ color: VERDE }} />}
              </button>
            ))}
          </div>
        ))}
      </AdminModal>

      <ConfirmActionModal
        open={Boolean(excluir)}
        title="Excluir postagem?"
        description={excluir?.status === "enviada" ? "Sai só do painel. A mensagem continua no grupo." : "A postagem deixa de existir e não sai para o grupo."}
        loading={ocupado}
        onCancel={() => setExcluir(null)}
        onConfirm={() => executar(async () => {
          if (!excluir) return;
          await waApi(`/grupo/posts/${excluir.id}`, "DELETE");
          setExcluir(null);
          toast.success("Excluída");
        })}
      />
    </div>
  );
}
