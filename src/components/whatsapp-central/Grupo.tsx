"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, ExternalLink, Layers, Loader2, Pencil, Plus, RefreshCw, Send, Smartphone, Trash2, Users, X, QrCode } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { AdminModal } from "@/components/membros/admin/shared";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { Switch } from "@/components/ui/Switch";
import type { GrupoConfig, GrupoPost } from "@/lib/whatsapp-grupo/rules";
import { waApi } from "./api";
import { EditorPostagem, FUSO, TIPOS, corpoDoRascunho, novoRascunho, rascunhoDe, type Rascunho } from "./EditorPostagem";
import { Cartao, Etiqueta, VERDE, Vazio, type Tom } from "./pecas";

const STATUS: Record<string, { rotulo: string; tom: Tom }> = {
  rascunho: { rotulo: "Rascunho", tom: "neutro" },
  agendada: { rotulo: "Agendada", tom: "azul" },
  enviando: { rotulo: "Saindo agora", tom: "ambar" },
  enviada: { rotulo: "Enviada", tom: "verde" },
  falhou: { rotulo: "Falhou", tom: "vermelho" },
  cancelada: { rotulo: "Cancelada", tom: "neutro" },
};
const PENDENTES = ["rascunho", "agendada", "falhou", "cancelada"];

const diaDe = (iso: string) => {
  const t = new Date(iso).toLocaleDateString("pt-BR", { timeZone: FUSO, weekday: "long", day: "2-digit", month: "2-digit" });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const horaDe = (iso: string) => new Date(iso).toLocaleTimeString("pt-BR", { timeZone: FUSO, hour: "2-digit", minute: "2-digit" });

/** Uma postagem avulsa ou uma sequência inteira, como aparece na agenda. */
interface Unidade { chave: string; posts: GrupoPost[]; status: GrupoPost["status"]; quando: string }

function statusDaSequencia(posts: GrupoPost[]): GrupoPost["status"] {
  const tem = (s: string) => posts.some((p) => p.status === s);
  if (tem("enviando")) return "enviando";
  if (posts.every((p) => p.status === "enviada")) return "enviada";
  if (tem("falhou")) return "falhou";
  if (tem("agendada")) return "agendada";
  if (posts.every((p) => p.status === "cancelada")) return "cancelada";
  if (tem("rascunho")) return "rascunho";
  return posts[0].status;
}

function unidades(posts: GrupoPost[]): Unidade[] {
  const porSeq = new Map<string, GrupoPost[]>();
  const lista: Unidade[] = [];
  for (const p of posts) {
    if (!p.sequencia_id) {
      lista.push({ chave: p.id, posts: [p], status: p.status, quando: p.agendada_para });
      continue;
    }
    const g = porSeq.get(p.sequencia_id);
    if (g) g.push(p);
    else porSeq.set(p.sequencia_id, [p]);
  }
  for (const [id, g] of Array.from(porSeq.entries())) {
    g.sort((a, b) => a.sequencia_ordem - b.sequencia_ordem);
    lista.push({ chave: id, posts: g, status: statusDaSequencia(g), quando: g[0].agendada_para });
  }
  return lista.sort((a, b) => a.quando.localeCompare(b.quando));
}

const resumoDe = (p: GrupoPost) => (p.tipo === "evento" ? p.evento_nome ?? "" : p.texto);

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
  const [sessao, setSessao] = useState<{ estado: string; conectado: boolean; numero: string | null } | null>(null);
  const [painel, setPainel] = useState("https://app.otomatic.com.br");
  const [erro, setErro] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<"proximas" | "enviadas" | "todas">("proximas");
  const [form, setForm] = useState<Rascunho | null>(null);
  const [excluir, setExcluir] = useState<Unidade | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [escolher, setEscolher] = useState<{ jid: string; nome: string; so_admins: boolean; participantes: number | null }[] | null>(null);
  const [carregandoGrupos, setCarregandoGrupos] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const j = await waApi<{ config: GrupoConfig; posts: GrupoPost[]; astracalls: boolean; sessao: typeof sessao; painel_astracalls: string }>("/grupo");
      setSessao(j.sessao);
      setPainel(j.painel_astracalls);
      setConfig(j.config);
      setPosts(j.posts);
      setAstra(j.astracalls);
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

  const salvarPost = (status: "rascunho" | "agendada") =>
    executar(async () => {
      if (!form) return;
      const corpo = corpoDoRascunho(form, status);
      const virouSequencia = form.blocos.length > 1;
      if (form.sequencia_id) {
        await waApi(`/grupo/sequencias/${form.sequencia_id}`, "PUT", corpo);
      } else if (form.id && !virouSequencia) {
        await waApi(`/grupo/posts/${form.id}`, "PUT", corpo);
        if (status === "agendada") await waApi(`/grupo/posts/${form.id}`, "PATCH", { acao: "agendar" });
      } else {
        // Nova, ou uma avulsa que ganhou blocos e virou sequência.
        await waApi("/grupo/posts", "POST", corpo);
        if (form.id) await waApi(`/grupo/posts/${form.id}`, "DELETE");
      }
      setForm(null);
      const n = form.blocos.length;
      toast.success(status === "rascunho" ? "Salvo em rascunho" : n > 1 ? `Sequência de ${n} blocos agendada` : "Postagem agendada");
    });

  const acao = (u: Unidade, nome: string, ok: string) =>
    executar(async () => {
      const seq = u.posts[0].sequencia_id;
      await waApi(seq ? `/grupo/sequencias/${seq}` : `/grupo/posts/${u.posts[0].id}`, "PATCH", { acao: nome });
      toast.success(ok);
    });

  if (erro) return <Vazio titulo="Não foi possível abrir o grupo" texto={erro} acao={<Botao icone={<RefreshCw size={13} />} onClick={() => void carregar()}>Tentar de novo</Botao>} />;
  if (!config) return <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div>;

  const agora = Date.now();
  const todas = unidades(posts);
  const visiveis = todas.filter((u) =>
    filtro === "proximas" ? ["rascunho", "agendada", "enviando", "falhou"].includes(u.status)
    : filtro === "enviadas" ? u.status === "enviada"
    : true,
  );
  const ordenados = filtro === "enviadas" ? [...visiveis].reverse() : visiveis;
  const dias: { dia: string; itens: Unidade[] }[] = [];
  for (const u of ordenados) {
    const d = diaDe(u.quando);
    const ultimo = dias[dias.length - 1];
    if (ultimo?.dia === d) ultimo.itens.push(u);
    else dias.push({ dia: d, itens: [u] });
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
        <div className="flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center sm:justify-between" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
          <div className="flex min-w-0 items-start gap-3">
            <Smartphone size={18} className="mt-0.5 shrink-0" style={{ color: sessao == null ? "var(--muted-foreground)" : sessao.conectado ? VERDE : "#f87171" }} />
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[var(--text-title)]">
                Número que posta (AstraCalls)
                {sessao == null ? <Etiqueta>Sem resposta</Etiqueta> : sessao.conectado ? <Etiqueta tom="verde">Conectado</Etiqueta> : <Etiqueta tom="vermelho">Desconectado</Etiqueta>}
              </p>
              <p className="mt-0.5 text-xs leading-5 text-[var(--muted-foreground)]">
                {sessao == null ? "Não foi possível consultar o AstraCalls agora. Abra o painel para conferir." : sessao.conectado ? `${sessao.numero ? `+${sessao.numero} · ` : ""}Pronto para postar.` : "Abra o painel do AstraCalls, clique em Reativar e leia o QR Code com o celular do número. As postagens esperam na fila."}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-2 sm:shrink-0 sm:flex-row">
            <Botao className="w-full sm:w-auto" icone={<RefreshCw size={13} />} disabled={ocupado} onClick={() => void carregar()}>Atualizar</Botao>
            <Botao className="w-full sm:w-auto" variante={sessao && !sessao.conectado ? "sucesso" : "vidro"} href="/meu-whatsapp" icone={<QrCode size={13} />}>{sessao && !sessao.conectado ? "Conectar em Meu WhatsApp" : "Meu WhatsApp"}</Botao>
            <Botao className="w-full sm:w-auto" href={painel} externo icone={<ExternalLink size={13} />}>Painel AstraCalls</Botao>
          </div>
        </div>
        <div className="rounded-2xl p-4" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
          <Linha titulo="Envio ligado" texto={config.ativo ? "As postagens agendadas saem sozinhas na hora marcada. Sequências saem em ordem, 3 segundos entre os blocos." : "Desligado: nada sai para o grupo. Agende à vontade e ligue quando quiser começar."}>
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

      <div className="flex flex-col gap-3 pt-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-3 gap-2 sm:flex">
          <Botao tamanho="md" variante={filtro === "proximas" ? "sucesso" : "vidro"} onClick={() => setFiltro("proximas")}>Próximas</Botao>
          <Botao tamanho="md" variante={filtro === "enviadas" ? "sucesso" : "vidro"} onClick={() => setFiltro("enviadas")}>Enviadas</Botao>
          <Botao tamanho="md" variante={filtro === "todas" ? "sucesso" : "vidro"} onClick={() => setFiltro("todas")}>Todas</Botao>
        </div>
        <Botao className="w-full sm:w-auto" variante="sucesso" tamanho="md" icone={<Plus size={15} />} onClick={() => setForm(novoRascunho())}>Nova postagem</Botao>
      </div>

      {dias.length === 0 ? (
        <Vazio
          titulo={filtro === "enviadas" ? "Nada enviado ainda" : "Agenda vazia"}
          texto={filtro === "enviadas" ? "As postagens aparecem aqui depois que saem." : "Crie uma postagem aqui ou peça ao Claude para agendar o mês pelo conector da Genesy."}
          acao={filtro !== "enviadas" ? <Botao variante="sucesso" icone={<Plus size={13} />} onClick={() => setForm(novoRascunho())}>Nova postagem</Botao> : undefined}
        />
      ) : (
        <div className="space-y-5">
          {dias.map((d) => (
            <section key={d.dia} className="space-y-2">
              <p className="px-1 text-xs font-semibold text-[var(--muted-foreground)]">{d.dia}</p>
              {d.itens.map((u) => {
                const p = u.posts[0];
                const seq = u.posts.length > 1 || Boolean(p.sequencia_id);
                const tipo = TIPOS.find((t) => t.id === p.tipo) ?? TIPOS[0];
                const st = STATUS[u.status] ?? STATUS.rascunho;
                const pendente = u.posts.some((x) => PENDENTES.includes(x.status)) && !u.posts.some((x) => x.status === "enviando");
                const editavel = PENDENTES.includes(u.status) && !u.posts.some((x) => x.status === "enviada" || x.status === "enviando");
                const erroDe = u.posts.find((x) => x.erro)?.erro;
                const enviados = u.posts.filter((x) => x.status === "enviada").length;
                return (
                  <Cartao key={u.chave} cor={u.status === "falhou" ? "#ef4444" : u.status === "enviada" ? VERDE : "#94a3b8"} brilho={0.08} className="p-4">
                    <div className="flex flex-wrap items-start gap-3">
                      <span className="w-12 shrink-0 pt-0.5 text-sm font-semibold tabular-nums text-[var(--text-title)]">{horaDe(u.quando)}</span>
                      <div className="min-w-0 flex-1 basis-60 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {seq ? <Etiqueta><Layers size={11} />Sequência · {u.posts.length} blocos</Etiqueta> : <Etiqueta><tipo.icone size={11} />{tipo.rotulo}</Etiqueta>}
                          <Etiqueta tom={st.tom}>{st.rotulo}{seq && enviados > 0 && enviados < u.posts.length ? ` ${enviados}/${u.posts.length}` : ""}</Etiqueta>
                          {p.origem === "claude" && <Etiqueta tom="azul">Claude</Etiqueta>}
                          {p.titulo && <span className="text-xs font-semibold text-[var(--text-title)]">{p.titulo}</span>}
                        </div>
                        {seq ? (
                          <ol className="space-y-1">
                            {u.posts.map((b, n) => {
                              const t = TIPOS.find((x) => x.id === b.tipo) ?? TIPOS[0];
                              return (
                                <li key={b.id} className="flex items-start gap-2 text-xs leading-5 text-[var(--muted-foreground)]">
                                  <span className="w-4 shrink-0 tabular-nums">{n + 1}.</span>
                                  <t.icone size={12} className="mt-1 shrink-0" />
                                  <span className="line-clamp-1 min-w-0 flex-1">{resumoDe(b)}</span>
                                  {b.status === "enviada" && <Check size={12} className="mt-1 shrink-0" style={{ color: VERDE }} />}
                                </li>
                              );
                            })}
                          </ol>
                        ) : (
                          <p className="line-clamp-2 whitespace-pre-line text-xs leading-5 text-[var(--muted-foreground)]">{resumoDe(p)}</p>
                        )}
                        {erroDe && <p className="text-[11px] text-red-400">{erroDe}</p>}
                      </div>
                      <div className="grid w-full grid-cols-2 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:justify-end">
                        {editavel && <Botao className="w-full sm:w-auto" icone={<Pencil size={13} />} onClick={() => setForm(rascunhoDe(u.posts))}>Editar</Botao>}
                        {pendente && u.status !== "agendada" && <Botao className="w-full sm:w-auto" variante="sucesso" icone={<Check size={13} />} disabled={ocupado} onClick={() => void acao(u, "agendar", "Agendada")}>Agendar</Botao>}
                        {pendente && u.status !== "cancelada" && <Botao className="w-full sm:w-auto" icone={<Send size={13} />} disabled={ocupado || !config.ativo} title={config.ativo ? undefined : "Ligue o envio do grupo primeiro"} onClick={() => void acao(u, "enviar_agora", "Sai no próximo minuto")}>Enviar agora</Botao>}
                        {u.status === "agendada" && <Botao className="w-full sm:w-auto" icone={<X size={13} />} disabled={ocupado} onClick={() => void acao(u, "cancelar", "Cancelada")}>Cancelar</Botao>}
                        {u.status !== "enviando" && <Botao className="w-full sm:w-auto" variante="perigo" aria-label={seq ? "Excluir sequência" : "Excluir postagem"} icone={<Trash2 size={13} />} onClick={() => setExcluir(u)}><span className="sm:hidden">Excluir</span></Botao>}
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
        title={form?.sequencia_id ? "Editar sequência" : form?.id ? "Editar postagem" : "Nova postagem"}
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
        {form && <EditorPostagem form={form} setForm={setForm} grupo={nomeGrupo} />}
      </AdminModal>

      <AdminModal open={Boolean(escolher)} title="Escolher o grupo" subtitle="Grupos em que o número do AstraCalls está. Ele precisa ser administrador do grupo para postar." onClose={() => setEscolher(null)} width="max-w-lg">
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
        title={excluir && excluir.posts.length > 1 ? `Excluir a sequência de ${excluir.posts.length} blocos?` : "Excluir postagem?"}
        description={excluir?.posts.some((x) => x.status === "enviada") ? "Sai só do painel. O que já foi enviado continua no grupo." : "Nada disso sai para o grupo."}
        loading={ocupado}
        onCancel={() => setExcluir(null)}
        onConfirm={() => executar(async () => {
          if (!excluir) return;
          const seq = excluir.posts[0].sequencia_id;
          await waApi(seq ? `/grupo/sequencias/${seq}` : `/grupo/posts/${excluir.posts[0].id}`, "DELETE");
          setExcluir(null);
          toast.success("Excluída");
        })}
      />
    </div>
  );
}
