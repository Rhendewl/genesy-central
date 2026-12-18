"use client";

// Agenda do atendimento por IA: contas do Google ligadas só a este módulo, quem
// recebe as reuniões, as regras de horário e o que já está marcado.
import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarCheck, CalendarClock, CalendarPlus, Copy, ExternalLink, Link2, MapPin, Save, Unplug, Video } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { Field, inputClass } from "@/components/membros/admin/shared";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import type { WaAgendaConfig } from "@/lib/whatsapp-central/agenda";
import { telefone, waApi, type Opcoes } from "./api";
import { Cartao, Etiqueta, VERDE } from "./pecas";

interface Conta { id: string; nome: string; google_email: string; recebe_reunioes: boolean; erro: string | null }
type Um<T> = T | T[] | null;
interface Reuniao { id: string; inicio: string; formato: "meet" | "presencial"; meet_url: string | null; google_event_url: string | null; contato_id: string | null; lead_id: string | null; wa_contatos: Um<{ nome: string; phone: string }>; wa_agendas: Um<{ nome: string; google_email: string }> }
interface Estado { config: WaAgendaConfig; agendas: Conta[]; reunioes: Reuniao[]; horarios: string[]; falhas: string[]; google_configurado: boolean }

const DIAS = [["1", "Segunda"], ["2", "Terça"], ["3", "Quarta"], ["4", "Quinta"], ["5", "Sexta"], ["6", "Sábado"], ["0", "Domingo"]] as const;
const CURTO = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const um = <T,>(v: Um<T>): T | null => (Array.isArray(v) ? v[0] ?? null : v);
const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Fortaleza", weekday: "short", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export function Agenda() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [config, setConfig] = useState<WaAgendaConfig | null>(null);
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [remover, setRemover] = useState<Conta | null>(null);

  const carregar = useCallback(async (manterEdicao = false) => {
    try {
      const e = await waApi<Estado>("/agenda");
      setEstado(e);
      if (!manterEdicao) setConfig(e.config);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, []);
  useEffect(() => {
    void carregar();
    void waApi<Opcoes>("/opcoes").then(setOpcoes).catch(() => undefined);
    const p = new URLSearchParams(window.location.search);
    if (p.get("agenda_conectada")) toast.success("Agenda conectada");
    if (p.get("agenda_erro")) toast.error(p.get("agenda_erro") === "sem_permissao" ? "O Google não liberou a agenda. Conecte de novo e marque as permissões de agenda." : "Não foi possível conectar a agenda");
  }, [carregar]);

  async function executar(chave: string, acao: () => Promise<void>, manterEdicao = true) {
    setOcupado(chave);
    try {
      await acao();
      await carregar(manterEdicao);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    } finally {
      setOcupado(null);
    }
  }
  const salvar = (c: WaAgendaConfig, ok: string) => executar("salvar", async () => {
    const r = await waApi<{ config: WaAgendaConfig }>("/agenda", "PUT", c);
    setConfig(r.config);
    toast.success(ok);
  });

  const porDia = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const h of estado?.horarios ?? []) m.set(h.slice(0, 10), [...(m.get(h.slice(0, 10)) ?? []), h.slice(11)]);
    return Array.from(m.entries()).slice(0, 5);
  }, [estado]);
  const etapas = useMemo(() => (opcoes?.pipelines ?? []).map((p) => ({ ...p, etapas: p.etapas.filter((e) => !e.final) })), [opcoes]);

  if (!estado || !config) return erro ? <Cartao className="p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</Cartao> : <div className="lc-card h-64 animate-pulse rounded-2xl" />;
  const recebem = estado.agendas.filter((a) => a.recebe_reunioes && !a.erro);
  const mudar = <K extends keyof WaAgendaConfig>(chave: K, valor: WaAgendaConfig[K]) => setConfig((c) => (c ? { ...c, [chave]: valor } : c));
  const mudarDia = (dia: string, par: [number, number] | null) => mudar("horarios", { ...config.horarios, [dia]: par });

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-4">
        {/* Ligar */}
        <Cartao cor={config.ativa ? VERDE : "#94a3b8"} brilho={config.ativa ? 0.22 : 0.08} className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[var(--text-title)]">Marcação de reunião pela IA</h2>
              <Etiqueta tom={config.ativa ? "verde" : "neutro"}>{config.ativa ? "Ligada" : "Desligada"}</Etiqueta>
            </div>
            <p className="mt-1 max-w-xl text-xs leading-5 text-[var(--muted-foreground)]">
              {config.ativa
                ? `Quando o lead qualifica, ela oferece horários livres e marca a reunião${recebem.length === 1 ? ` na agenda de ${recebem[0].nome || recebem[0].google_email}` : ""}, com o resumo do lead e o link do cartão no CRM.`
                : "Desligada, ela qualifica e passa o lead para uma pessoa combinar o horário, como hoje."}
            </p>
          </div>
          <Botao variante={config.ativa ? "vidro" : "sucesso"} tamanho="md" carregando={ocupado === "salvar"} disabled={!config.ativa && !recebem.length} title={!recebem.length ? "Conecte uma agenda primeiro" : undefined} onClick={() => void salvar({ ...config, ativa: !config.ativa }, config.ativa ? "Marcação de reunião desligada" : "Marcação de reunião ligada")}>
            {config.ativa ? "Desligar" : "Ligar"}
          </Botao>
        </Cartao>

        {/* Contas */}
        <Cartao brilho={0} className="space-y-4 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--text-title)]">Agendas conectadas</h2>
              <p className="mt-1 max-w-xl text-xs leading-5 text-[var(--muted-foreground)]">Conexões só deste módulo, separadas do calendário da plataforma. Marque em qual agenda a IA marca as reuniões.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Botao variante="sucesso" icone={<CalendarPlus size={13} />} href="/api/whatsapp-central/agenda/conectar" disabled={!estado.google_configurado}>Conectar uma conta Google</Botao>
              <Botao icone={<Link2 size={13} />} carregando={ocupado === "convite"} disabled={!estado.google_configurado} onClick={() => void executar("convite", async () => setLink((await waApi<{ link: string }>("/agenda", "PATCH", { acao: "convite" })).link))}>Gerar link para o closer</Botao>
            </div>
          </div>
          {!estado.google_configurado && <p className="text-xs" style={{ color: "#fbbf24" }}>O servidor está sem as chaves do Google (GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET).</p>}
          {link && (
            <div className="rounded-2xl p-3.5" style={{ boxShadow: "inset 2px 0 0 #38bdf8, inset 0 0 0 1px var(--border)" }}>
              <p className="text-xs leading-5 text-[var(--text-title)]">Envie este link para quem vai atender as reuniões. A pessoa entra com a conta Google dela e a agenda aparece aqui. Vale por 3 dias e para uma conexão só.</p>
              <div className="mt-2 flex gap-2">
                <input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className={`${inputClass} w-full min-w-0 text-xs`} />
                <Botao icone={<Copy size={13} />} onClick={() => void navigator.clipboard.writeText(link).then(() => toast.success("Link copiado"))}>Copiar</Botao>
              </div>
            </div>
          )}
          {estado.agendas.length === 0 ? (
            <p className="rounded-2xl px-4 py-6 text-center text-xs leading-5 text-[var(--muted-foreground)]" style={{ boxShadow: "inset 0 0 0 1px var(--border)" }}>Nenhuma agenda conectada. Conecte a sua conta, ou gere o link para o closer conectar a dele.</p>
          ) : (
            <ul className="space-y-2">
              {estado.agendas.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5" style={{ boxShadow: `inset 0 0 0 1px ${a.erro ? "rgba(248,113,113,.5)" : a.recebe_reunioes ? "color-mix(in srgb, #22c55e 45%, transparent)" : "var(--border)"}` }}>
                  <div className="min-w-0 flex-1">
                    <input
                      aria-label="Nome de quem atende"
                      defaultValue={a.nome}
                      onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== a.nome) void executar(`nome:${a.id}`, async () => { await waApi("/agenda", "PATCH", { id: a.id, nome: v }); toast.success("Nome atualizado"); }); }}
                      className="w-full max-w-xs rounded-lg bg-transparent px-1.5 py-0.5 text-[13px] font-semibold text-[var(--text-title)] outline-none hover:bg-[var(--hover)] focus:bg-[var(--hover)]"
                    />
                    <p className="px-1.5 text-[11px] text-[var(--muted-foreground)]">{a.google_email}</p>
                    {a.erro && <p className="mt-1 px-1.5 text-[11px] font-medium" style={{ color: "#f87171" }}>{a.erro}</p>}
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-title)]">
                    <input type="checkbox" checked={a.recebe_reunioes} disabled={Boolean(ocupado)} onChange={(e) => void executar(`recebe:${a.id}`, async () => { await waApi("/agenda", "PATCH", { id: a.id, recebe_reunioes: e.target.checked }); })} className="h-4 w-4 accent-[#22c55e]" />
                    A IA marca nesta agenda
                  </label>
                  <Botao variante="fantasma" tamanho="icone" aria-label={`Desconectar ${a.google_email}`} icone={<Unplug size={14} />} onClick={() => setRemover(a)} />
                </li>
              ))}
            </ul>
          )}
          {recebem.length > 1 && <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">Com mais de uma agenda marcada, um horário é oferecido se alguma estiver livre, e a reunião vai para a primeira livre, na ordem da lista.</p>}
          <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">O nome acima é como a IA apresenta quem vai atender (&quot;reunião com Alex&quot;). Clique nele para mudar.</p>
        </Cartao>

        {/* Regras */}
        <Cartao brilho={0} className="space-y-4 p-5">
          <h2 className="text-sm font-semibold text-[var(--text-title)]">Regras da reunião</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Duração (minutos)"><input type="number" min={15} max={240} step={15} value={config.reuniao_minutos} onChange={(e) => mudar("reuniao_minutos", Number(e.target.value) || 60)} className={`${inputClass} w-full`} /></Field>
            <Field label="Antecedência mínima (horas)" hint="24 ou mais: nunca marca para o mesmo dia."><input type="number" min={0} max={336} value={config.antecedencia_horas} onChange={(e) => mudar("antecedencia_horas", Number(e.target.value) || 0)} className={`${inputClass} w-full`} /></Field>
            <Field label="Título do evento"><input value={config.titulo} onChange={(e) => mudar("titulo", e.target.value)} maxLength={120} className={`${inputClass} w-full`} /></Field>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--text-title)]">Dias e horários em que ela pode marcar</p>
            <div className="space-y-1.5">
              {DIAS.map(([dia, nome]) => {
                const par = config.horarios[dia];
                return (
                  <div key={dia} className="flex flex-wrap items-center gap-2.5 rounded-xl px-3 py-2" style={{ background: par ? "var(--hover)" : "transparent", boxShadow: "inset 0 0 0 1px var(--border)" }}>
                    <label className="flex w-28 cursor-pointer items-center gap-2 text-[13px] font-medium text-[var(--text-title)]">
                      <input type="checkbox" checked={Boolean(par)} onChange={(e) => mudarDia(dia, e.target.checked ? [9, dia === "6" ? 13 : 19] : null)} className="h-4 w-4 accent-[#22c55e]" /> {nome}
                    </label>
                    {par ? (
                      <span className="flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]">
                        das <input type="number" aria-label={`${nome}: início`} min={0} max={23} value={par[0]} onChange={(e) => mudarDia(dia, [Number(e.target.value) || 0, par[1]])} className={`${inputClass} !h-8 w-16 text-center`} />h
                        às <input type="number" aria-label={`${nome}: fim`} min={1} max={24} value={par[1]} onChange={(e) => mudarDia(dia, [par[0], Number(e.target.value) || 0])} className={`${inputClass} !h-8 w-16 text-center`} />h
                      </span>
                    ) : <span className="text-xs text-[var(--muted-foreground)]">Não marca</span>}
                  </div>
                );
              })}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Endereço para reunião presencial" hint="O padrão é Google Meet, criado com o evento. Com endereço aqui, ela pode oferecer presencial quando fizer sentido.">
              <input value={config.endereco_presencial} onChange={(e) => mudar("endereco_presencial", e.target.value)} maxLength={300} placeholder="Rua, número, sala, cidade" className={`${inputClass} w-full`} />
            </Field>
            <Field label="Etapa do CRM depois de marcar" hint="Sem etapa aqui, o lead vai para a etapa de qualificado definida em Atendimento IA.">
              <select value={config.stage_reuniao_id ?? ""} onChange={(e) => mudar("stage_reuniao_id", e.target.value || null)} className={`${inputClass} w-full`}>
                <option value="">Usar a etapa de qualificado</option>
                {etapas.map((p) => <optgroup key={p.id} label={p.nome}>{p.etapas.map((e) => <option key={e.id} value={e.id}>{e.nome}</option>)}</optgroup>)}
              </select>
            </Field>
          </div>
          <div className="flex justify-end">
            <Botao variante="sucesso" tamanho="md" icone={<Save size={14} />} carregando={ocupado === "salvar"} onClick={() => void salvar(config, "Regras salvas")}>Salvar regras</Botao>
          </div>
        </Cartao>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-4">
        <Cartao cor={VERDE} className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-title)]"><CalendarCheck size={15} style={{ color: "#4ade80" }} /> Reuniões marcadas</h2>
          {estado.reunioes.length === 0 ? (
            <p className="mt-3 text-xs leading-5 text-[var(--muted-foreground)]">Nenhuma reunião marcada pela IA ainda.</p>
          ) : (
            <ul className="mt-3 divide-y divide-[var(--border)]">
              {estado.reunioes.map((r) => {
                const c = um(r.wa_contatos);
                const a = um(r.wa_agendas);
                return (
                  <li key={r.id} className="py-2.5">
                    <p className="text-[13px] font-semibold capitalize text-[var(--text-title)]">{quando(r.inicio)}</p>
                    <p className="text-xs text-[var(--muted-foreground)]">{c?.nome || (c ? telefone(c.phone) : "Contato")} · com {a?.nome || a?.google_email || "agenda removida"}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <Etiqueta tom="azul">{r.formato === "meet" ? <><Video size={11} /> Meet</> : <><MapPin size={11} /> Presencial</>}</Etiqueta>
                      {r.contato_id && <Botao variante="fantasma" href={`/whatsapp?aba=conversas&contato=${r.contato_id}`}>Conversa</Botao>}
                      {r.lead_id && <Botao variante="fantasma" href={`/crm?lead=${r.lead_id}`}>Lead</Botao>}
                      {r.google_event_url && <Botao variante="fantasma" href={r.google_event_url} externo icone={<ExternalLink size={11} />}>Agenda</Botao>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Cartao>
        <Cartao brilho={0} className="p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--text-title)]"><CalendarClock size={15} /> O que ela ofereceria agora</h2>
          <p className="mt-1 text-[11px] leading-4 text-[var(--muted-foreground)]">Horários livres nas agendas marcadas, pelas regras salvas.</p>
          {estado.falhas.length > 0 && <p className="mt-2 text-xs" style={{ color: "#f87171" }}>Sem resposta do Google para: {estado.falhas.join(", ")}.</p>}
          {porDia.length === 0 ? (
            <p className="mt-3 text-xs leading-5 text-[var(--muted-foreground)]">{recebem.length ? "Nenhum horário livre nos próximos dias." : "Conecte uma agenda para ver os horários."}</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {porDia.map(([dia, horas]) => (
                <li key={dia}>
                  <p className="text-xs font-semibold text-[var(--text-title)]">{CURTO[new Date(`${dia}T12:00:00-03:00`).getUTCDay()]} {dia.slice(8, 10)}/{dia.slice(5, 7)}</p>
                  <div className="mt-1 flex flex-wrap gap-1">{horas.map((h) => <span key={h} className="rounded-md px-1.5 py-0.5 text-[11px] tabular-nums text-[var(--muted-foreground)]" style={{ boxShadow: "inset 0 0 0 1px var(--border)" }}>{h}</span>)}</div>
                </li>
              ))}
            </ul>
          )}
        </Cartao>
      </aside>

      <ConfirmActionModal
        open={Boolean(remover)}
        title="Desconectar esta agenda?"
        description={`A IA deixa de ver e de marcar na agenda de ${remover?.google_email ?? ""}. As reuniões já marcadas continuam no Google.`}
        confirmLabel="Desconectar"
        loading={ocupado === "remover"}
        onCancel={() => setRemover(null)}
        onConfirm={() => void executar("remover", async () => {
          if (!remover) return;
          await waApi(`/agenda?id=${remover.id}`, "DELETE");
          setRemover(null);
          toast.success("Agenda desconectada");
        }, false)}
      />
    </div>
  );
}
