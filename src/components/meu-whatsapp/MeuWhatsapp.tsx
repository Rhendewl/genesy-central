"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Disparos } from "./Disparos";
import { Loader2, Megaphone, Pencil, Plus, Power, QrCode, RefreshCw, Send, Smartphone, Trash2, Users, Zap } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { Botao } from "@/components/lp/admin/ui";
import { AdminModal, Field, inputClass } from "@/components/membros/admin/shared";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { Switch } from "@/components/ui/Switch";
import { Cartao, Etiqueta, VERDE, Vazio, type Tom } from "@/components/whatsapp-central/pecas";
import { aplicarNome, type Modelo } from "@/lib/whatsapp-corretor/rules";
import { mwApi, quando, telefoneBonito, type Conexao, type Painel } from "./api";
import { EditorModelo } from "./EditorModelo";

const ESTADO: Record<Conexao["estado"], { rotulo: string; tom: Tom }> = {
  conectado: { rotulo: "Conectado", tom: "verde" },
  aguardando: { rotulo: "Aguardando leitura", tom: "ambar" },
  desconectado: { rotulo: "Desconectado", tom: "vermelho" },
};

const STATUS: Record<string, { rotulo: string; tom: Tom }> = {
  fila: { rotulo: "Na fila", tom: "azul" },
  enviando: { rotulo: "Saindo agora", tom: "ambar" },
  enviada: { rotulo: "Enviada", tom: "verde" },
  falhou: { rotulo: "Falhou", tom: "vermelho" },
  pulada: { rotulo: "Não enviada", tom: "neutro" },
};

// ── Conectar (QR Code ou código pelo celular) ─────────────────────────────────

function Conectar({ aberto, corretor, onFechar, onConectou }: { aberto: boolean; corretor: string | null; onFechar: () => void; onConectou: () => void }) {
  const [modo, setModo] = useState<"qr" | "codigo">("qr");
  const [qr, setQr] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [telefone, setTelefone] = useState("");
  const [codigo, setCodigo] = useState<string | null>(null);
  const vivo = useRef(false);

  const buscarQr = useCallback(async () => {
    setCarregando(true);
    setErro(null);
    try {
      const r = await mwApi<{ qr?: string | null; conectado?: boolean }>("/conexao", "POST", { modo: "qr", corretor });
      if (!vivo.current) return;
      if (r.conectado) { onConectou(); return; }
      setQr(r.qr ?? null);
      if (!r.qr) setErro("O QR Code não chegou a tempo. Toque em \"Gerar outro\".");
    } catch (e) {
      if (vivo.current) setErro(e instanceof Error ? e.message : "Não foi possível gerar o QR Code");
    } finally {
      if (vivo.current) setCarregando(false);
    }
  }, [corretor, onConectou]);

  // Ao abrir: no computador começa pelo QR; no celular, pelo código (não dá para ler a própria tela).
  useEffect(() => {
    vivo.current = aberto;
    if (!aberto) { setQr(null); setCodigo(null); setErro(null); return; }
    const celular = typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches;
    setModo(celular ? "codigo" : "qr");
    if (!celular) void buscarQr();
    return () => { vivo.current = false; };
  }, [aberto, buscarQr]);

  // O QR do WhatsApp vence em uns 20 s: troca sozinho enquanto a janela está aberta.
  useEffect(() => {
    if (!aberto || modo !== "qr" || !qr) return;
    const t = setTimeout(() => void buscarQr(), 25_000);
    return () => clearTimeout(t);
  }, [aberto, modo, qr, buscarQr]);

  // Confere a conexão a cada 4 s.
  useEffect(() => {
    if (!aberto) return;
    const t = setInterval(async () => {
      try {
        const r = await mwApi<{ conexao: Conexao }>(`/conexao${corretor ? `?corretor=${corretor}` : ""}`);
        if (r.conexao.estado === "conectado" && vivo.current) onConectou();
      } catch { /* tenta de novo no próximo ciclo */ }
    }, 4000);
    return () => clearInterval(t);
  }, [aberto, corretor, onConectou]);

  async function pedirCodigo() {
    setCarregando(true);
    setErro(null);
    try {
      const r = await mwApi<{ codigo: string }>("/conexao", "POST", { modo: "codigo", telefone, corretor });
      setCodigo(r.codigo);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível gerar o código");
    } finally {
      setCarregando(false);
    }
  }

  const codigoBonito = codigo ? `${codigo.slice(0, 4)}-${codigo.slice(4)}` : "";

  return (
    <AdminModal open={aberto} onClose={onFechar} width="max-w-lg" title="Conectar meu WhatsApp" subtitle="Use o WhatsApp em que você atende os seus leads.">
      <div className="space-y-4">
        <div className="lc-capsula inline-flex w-full gap-1 rounded-full p-1">
          {(["qr", "codigo"] as const).map((m) => (
            <button key={m} type="button" onClick={() => { setModo(m); setErro(null); if (m === "qr" && !qr) void buscarQr(); }}
              className={`inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-full text-xs font-semibold ${modo === m ? "lc-selecao text-[var(--text-title)]" : "text-[var(--muted-foreground)]"}`}>
              {m === "qr" ? <QrCode size={14} /> : <Smartphone size={14} />}
              {m === "qr" ? "QR Code" : "Pelo celular"}
            </button>
          ))}
        </div>

        {modo === "qr" ? (
          <div className="space-y-3 text-center">
            <div className="mx-auto flex h-[264px] w-[264px] items-center justify-center rounded-2xl bg-white p-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- QR em data URL, gerado na hora */}
              {qr && !carregando ? <img src={qr} alt="QR Code para conectar o WhatsApp" className="h-full w-full" /> : <Loader2 className="animate-spin text-slate-400" size={28} />}
            </div>
            <ol className="mx-auto max-w-sm space-y-1 text-left text-xs leading-5 text-[var(--muted-foreground)]">
              <li>1. Abra o WhatsApp no celular.</li>
              <li>2. Toque em <b>Configurações</b> (iPhone) ou nos <b>três pontinhos</b> (Android).</li>
              <li>3. Entre em <b>Aparelhos conectados › Conectar aparelho</b>.</li>
              <li>4. Aponte a câmera para o QR Code.</li>
            </ol>
            <Botao icone={<RefreshCw size={13} />} carregando={carregando} onClick={() => void buscarQr()}>Gerar outro</Botao>
          </div>
        ) : (
          <div className="space-y-3">
            {!codigo ? (
              <>
                <Field label="Seu número de WhatsApp (com DDD)">
                  <input inputMode="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="83 99999-9999" className={`${inputClass} w-full`} />
                </Field>
                <Botao variante="primario" className="w-full justify-center" carregando={carregando} onClick={pedirCodigo}>Gerar código</Botao>
              </>
            ) : (
              <>
                <p className="text-center text-3xl font-bold tracking-[0.2em] text-[var(--text-title)]">{codigoBonito}</p>
                <ol className="space-y-1 text-xs leading-5 text-[var(--muted-foreground)]">
                  <li>1. No WhatsApp, entre em <b>Aparelhos conectados › Conectar aparelho</b>.</li>
                  <li>2. Toque em <b>Conectar com número de telefone</b>.</li>
                  <li>3. Digite o código acima. Ele vale por poucos minutos.</li>
                </ol>
                <Botao className="w-full justify-center" onClick={() => setCodigo(null)}>Gerar outro código</Botao>
              </>
            )}
          </div>
        )}
        {erro && <p className="text-xs font-semibold text-red-400">{erro}</p>}
        <p className="flex items-center justify-center gap-2 text-[11px] text-[var(--muted-foreground)]"><Loader2 size={12} className="animate-spin" /> Esperando o WhatsApp confirmar…</p>
      </div>
    </AdminModal>
  );
}

// ── Testar um modelo no próprio WhatsApp ──────────────────────────────────────

function Testar({ modelo, numero, corretor, onFechar }: { modelo: Modelo | null; numero: string | null; corretor: string | null; onFechar: () => void }) {
  const [telefone, setTelefone] = useState("");
  const [nome, setNome] = useState("Maria");
  const [enviando, setEnviando] = useState(false);
  useEffect(() => { if (modelo) setTelefone(numero ? numero.replace(/^55/, "") : ""); }, [modelo, numero]);
  async function enviar() {
    if (!modelo) return;
    setEnviando(true);
    try {
      await mwApi("/teste", "POST", { modelo_id: modelo.id, telefone, nome, corretor });
      toast.success("Teste enviado. Confira o WhatsApp.");
      onFechar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar");
    } finally {
      setEnviando(false);
    }
  }
  return (
    <AdminModal open={Boolean(modelo)} onClose={onFechar} width="max-w-md" title="Testar mensagem" subtitle="Manda os 2 blocos do seu WhatsApp para o número que você escolher."
      footer={<div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end"><Botao className="w-full justify-center sm:w-auto" onClick={onFechar}>Cancelar</Botao><Botao variante="primario" className="w-full justify-center sm:w-auto" icone={<Send size={13} />} carregando={enviando} onClick={enviar}>Enviar teste</Botao></div>}>
      <div className="space-y-3">
        <Field label="Para o número (com DDD)" hint="Mande para outro número seu ou de um colega: no próprio número a mensagem cai na conversa com você mesmo.">
          <input inputMode="tel" value={telefone} onChange={(e) => setTelefone(e.target.value)} placeholder="83 99999-9999" className={`${inputClass} w-full`} />
        </Field>
        <Field label="Nome do lead no teste">
          <input value={nome} onChange={(e) => setNome(e.target.value)} className={`${inputClass} w-full`} />
        </Field>
      </div>
    </AdminModal>
  );
}

// ── Página ────────────────────────────────────────────────────────────────────

const ABAS = [
  { id: "resposta", rotulo: "Resposta automática", icone: Zap },
  { id: "disparos", rotulo: "Disparos", icone: Megaphone },
] as const;

export function MeuWhatsapp() {
  const router = useRouter();
  const params = useSearchParams();
  const aba = params.get("aba") === "disparos" ? "disparos" : "resposta";
  const trocarAba = (id: string) => router.replace(id === "resposta" ? "/meu-whatsapp" : `/meu-whatsapp?aba=${id}`, { scroll: false });
  const [painel, setPainel] = useState<Painel | null>(null);
  const [corretor, setCorretor] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [conectando, setConectando] = useState(false);
  const [editor, setEditor] = useState<{ modelo: Modelo | null; padrao: boolean } | null>(null);
  const [testando, setTestando] = useState<Modelo | null>(null);
  const [apagar, setApagar] = useState<Modelo | null>(null);
  const [desconectar, setDesconectar] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async (quem: string | null = corretor) => {
    try {
      const r = await mwApi<Painel>(quem ? `?corretor=${quem}` : "");
      setPainel(r);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível carregar");
    } finally {
      setCarregando(false);
    }
  }, [corretor]);

  useEffect(() => { void carregar(); }, [carregar]);

  const alvo = painel && !painel.alvo.proprio ? painel.alvo.id : null;

  async function ligar(ativo: boolean) {
    setSalvando(true);
    try {
      const r = await mwApi<{ conexao: Conexao }>("", "PUT", { ativo, corretor: alvo });
      setPainel((p) => (p ? { ...p, conexao: r.conexao } : p));
      toast.success(ativo ? "Resposta automática ligada" : "Resposta automática desligada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  async function sair() {
    try {
      await mwApi(`/conexao${alvo ? `?corretor=${alvo}` : ""}`, "DELETE");
      toast.success("WhatsApp desconectado");
      await carregar();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível desconectar");
    }
  }

  async function removerModelo(m: Modelo) {
    try {
      await mwApi(`/modelos/${m.id}${alvo ? `?corretor=${alvo}` : ""}`, "DELETE");
      setPainel((p) => (p ? { ...p, modelos: p.modelos.filter((x) => x.id !== m.id) } : p));
      toast.success("Modelo apagado");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível apagar");
    }
  }

  const onConectou = useCallback(() => {
    setConectando(false);
    toast.success("WhatsApp conectado!");
    void carregar();
  }, [carregar]);

  if (carregando || !painel) {
    return <div className="flex min-h-[60vh] items-center justify-center"><Loader2 className="animate-spin text-[var(--muted-foreground)]" /></div>;
  }

  const { conexao, modelos, envios, equipe, formularios } = painel;
  const estado = ESTADO[conexao.estado];
  const temPadrao = modelos.some((m) => m.padrao);
  const nomeForm = (chave: string) => formularios.find((f) => f.chave === chave)?.nome ?? chave.replace(/^(id|nome):/, "");

  return (
    <div className="dashboard-geral-bg wa-tema">
      <div className="relative isolate mx-auto mb-24 max-w-6xl space-y-5 px-4 pb-10 sm:px-6">
        <div aria-hidden className="modulo-vidro" />
        <div className="-mx-4 sm:-mx-6">
          <Header title="Meu WhatsApp" subtitle={aba === "disparos" ? "Mensagens para vários leads, pelo seu WhatsApp, em ritmo de gente" : "O lead novo recebe sua mensagem na hora, pelo seu WhatsApp"} />
        </div>

        <div className="lc-capsula inline-flex w-full gap-1 rounded-full p-1 sm:w-auto">
          {ABAS.map((a) => (
            <button key={a.id} type="button" onClick={() => trocarAba(a.id)} aria-pressed={aba === a.id}
              className={`inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-full px-4 text-xs font-semibold sm:flex-none ${aba === a.id ? "lc-selecao text-[var(--text-title)]" : "text-[var(--muted-foreground)]"}`}>
              <a.icone size={14} /> {a.rotulo}
            </button>
          ))}
        </div>

        {equipe && (
          <Cartao cor={VERDE} brilho={0.14} className="space-y-3 p-4 sm:p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-title)]"><Users size={16} /> Equipe</div>
            <div className="flex flex-wrap gap-2">
              {equipe.map((p) => {
                const ativa = p.id === painel.alvo.id;
                return (
                  <button key={p.id} type="button" onClick={() => { const quem = p.id === painel.eu.id ? null : p.id; setCorretor(quem); setCarregando(true); }}
                    className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${ativa ? "lc-selecao text-[var(--text-title)]" : "lc-capsula text-[var(--muted-foreground)]"}`}>
                    <span className="h-2 w-2 rounded-full" style={{ background: p.estado === "conectado" ? (p.ativo ? VERDE : "#f59e0b") : "#94a3b8" }} />
                    {p.nome.split(" ")[0]}{p.dono ? " (você)" : ""}
                    {p.enviadas_7d > 0 && <span className="opacity-70">· {p.enviadas_7d}</span>}
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[var(--muted-foreground)]">Verde: conectado e respondendo · amarelo: conectado, resposta desligada · cinza: sem WhatsApp. O número ao lado é quantos leads receberam mensagem em 7 dias.</p>
          </Cartao>
        )}

        {aba === "disparos" ? (
          <Disparos corretor={alvo} />
        ) : (
          <>
        {!painel.astracalls && (
          <Cartao cor="#f59e0b" className="p-4 text-sm text-[var(--text-title)]">O WhatsApp (AstraCalls) não está configurado no servidor. Fale com o administrador.</Cartao>
        )}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <Cartao cor={VERDE} className="space-y-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[var(--text-title)]">{painel.alvo.proprio ? "Seu WhatsApp" : `WhatsApp de ${painel.alvo.nome}`}</p>
                <p className="text-xs text-[var(--muted-foreground)]">{conexao.numero ? telefoneBonito(conexao.numero) : "Nenhum número conectado"}</p>
              </div>
              <Etiqueta tom={estado.tom}>{estado.rotulo}</Etiqueta>
            </div>
            {conexao.ultimo_erro && conexao.estado !== "conectado" && <p className="text-xs font-semibold text-red-400">{conexao.ultimo_erro}</p>}

            {conexao.estado === "conectado" ? (
              <>
                <label className="flex items-start gap-3 rounded-2xl p-3" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
                  <Switch checked={conexao.ativo} label="Resposta automática" onChange={(v) => { if (!salvando) void ligar(v); }} />
                  <span>
                    <span className="block text-sm font-semibold text-[var(--text-title)]">Resposta automática {conexao.ativo ? "ligada" : "desligada"}</span>
                    <span className="text-xs leading-5 text-[var(--muted-foreground)]">Lead novo que cair para {painel.alvo.proprio ? "você" : "esta pessoa"} no CRM recebe 2 mensagens em até 1 minuto, 24 horas por dia.</span>
                  </span>
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Botao className="w-full justify-center sm:w-auto" icone={<RefreshCw size={13} />} onClick={() => void carregar()}>Atualizar</Botao>
                  <Botao variante="perigo" className="w-full justify-center sm:w-auto" icone={<Power size={13} />} onClick={() => setDesconectar(true)}>Desconectar</Botao>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs leading-5 text-[var(--muted-foreground)]">Conecte o WhatsApp em que você atende. Leva menos de um minuto: é igual a abrir o WhatsApp Web.</p>
                <Botao variante="primario" className="w-full justify-center" icone={<QrCode size={14} />} disabled={!painel.astracalls} onClick={() => setConectando(true)}>Conectar WhatsApp</Botao>
              </>
            )}
            <div className="space-y-1.5 border-t border-[var(--glass-border)] pt-3 text-[11px] leading-4 text-[var(--muted-foreground)]">
              <p>• Só sai mensagem para quem acabou de pedir contato (lead de até 20 minutos).</p>
              <p>• Cada lead recebe uma vez só, e no máximo 20 por hora neste número. Sem mensagem de cobrança depois.</p>
              <p>• É a conexão não oficial do WhatsApp. Mensagem para muita gente que não pediu pode bloquear o número.</p>
            </div>
          </Cartao>

          <Cartao cor="#60a5fa" brilho={0.16} className="space-y-3 p-4 sm:p-5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-[var(--text-title)]">Modelos de mensagem</p>
                <p className="text-xs text-[var(--muted-foreground)]">Um por imóvel (pelos formulários) e um padrão para o resto.</p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                {!temPadrao && <Botao className="w-full justify-center sm:w-auto" onClick={() => setEditor({ modelo: null, padrao: true })}>Criar padrão</Botao>}
                <Botao variante="primario" className="w-full justify-center sm:w-auto" icone={<Plus size={14} />} onClick={() => setEditor({ modelo: null, padrao: false })}>Novo modelo</Botao>
              </div>
            </div>
            {modelos.length === 0 ? (
              <Vazio titulo="Nenhum modelo ainda" texto="Crie o modelo de um imóvel preenchendo m², valores, bairro e o diferencial. A mensagem se monta sozinha, curta e em 2 blocos." />
            ) : (
              <div className="space-y-2">
                {modelos.map((m) => (
                  <div key={m.id} className="space-y-2 rounded-2xl p-3" style={{ background: "color-mix(in srgb, var(--text-title) 4%, transparent)" }}>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text-title)]">{m.padrao ? "Modelo padrão" : m.nome}</p>
                      {!m.ativo && <Etiqueta>Pausado</Etiqueta>}
                      {m.padrao && <Etiqueta tom="azul">Para os outros formulários</Etiqueta>}
                    </div>
                    {!m.padrao && <p className="truncate text-[11px] text-[var(--muted-foreground)]">Formulários: {m.formularios.map(nomeForm).join(" · ")}</p>}
                    <p className="line-clamp-2 whitespace-pre-line text-xs leading-5 text-[var(--muted-foreground)]">{aplicarNome(m.bloco2, "Maria")}</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Botao className="w-full justify-center sm:w-auto" icone={<Pencil size={13} />} onClick={() => setEditor({ modelo: m, padrao: m.padrao })}>Editar</Botao>
                      <Botao className="w-full justify-center sm:w-auto" icone={<Send size={13} />} disabled={conexao.estado !== "conectado"} onClick={() => setTestando(m)}>Testar</Botao>
                      <Botao variante="perigo" className="w-full justify-center sm:w-auto" icone={<Trash2 size={13} />} onClick={() => setApagar(m)}>Apagar</Botao>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Cartao>
        </div>

        <Cartao cor="#94a3b8" brilho={0.1} className="space-y-3 p-4 sm:p-5">
          <p className="text-sm font-semibold text-[var(--text-title)]">Últimos leads</p>
          {envios.length === 0 ? (
            <p className="text-xs text-[var(--muted-foreground)]">Assim que um lead novo cair {painel.alvo.proprio ? "para você" : "para esta pessoa"} com a resposta ligada, ele aparece aqui.</p>
          ) : (
            <div className="divide-y divide-[var(--glass-border)]">
              {envios.map((e) => {
                const s = STATUS[e.status] ?? STATUS.pulada;
                return (
                  <div key={e.id} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:gap-3">
                    <p className="min-w-0 flex-1 truncate text-sm text-[var(--text-title)]">{e.lead_nome || "Lead sem nome"}</p>
                    {e.motivo && e.status !== "enviada" && <p className="text-[11px] text-[var(--muted-foreground)] sm:max-w-[45%] sm:truncate">{e.motivo}</p>}
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[var(--muted-foreground)]">{quando(e.enviada_em ?? e.created_at)}</span>
                      <Etiqueta tom={s.tom}>{s.rotulo}</Etiqueta>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Cartao>
          </>
        )}
      </div>

      <Conectar aberto={conectando} corretor={alvo} onFechar={() => { setConectando(false); void carregar(); }} onConectou={onConectou} />
      <EditorModelo
        aberto={Boolean(editor)}
        modelo={editor?.modelo ?? null}
        padrao={editor?.padrao ?? false}
        apresentacao={painel.apresentacao_padrao}
        formularios={formularios}
        corretor={alvo}
        onFechar={() => setEditor(null)}
        onSalvo={(m) => {
          setEditor(null);
          setPainel((p) => (p ? { ...p, modelos: [m, ...p.modelos.filter((x) => x.id !== m.id)].sort((a, b) => Number(b.padrao) - Number(a.padrao)) } : p));
        }}
      />
      <Testar modelo={testando} numero={conexao.numero} corretor={alvo} onFechar={() => setTestando(null)} />
      <ConfirmActionModal
        open={Boolean(apagar)}
        title="Apagar modelo?"
        description={apagar ? `"${apagar.padrao ? "Modelo padrão" : apagar.nome}" deixa de ser usado. Os leads desses formulários passam a receber o modelo padrão, se houver.` : ""}
        confirmLabel="Apagar"
        onCancel={() => setApagar(null)}
        onConfirm={() => { const m = apagar; setApagar(null); if (m) void removerModelo(m); }}
      />
      <ConfirmActionModal
        open={desconectar}
        title="Desconectar o WhatsApp?"
        description="A resposta automática para e o aparelho some da lista de aparelhos conectados. Dá para conectar de novo quando quiser."
        confirmLabel="Desconectar"
        onCancel={() => setDesconectar(false)}
        onConfirm={() => { setDesconectar(false); void sair(); }}
      />
    </div>
  );
}
