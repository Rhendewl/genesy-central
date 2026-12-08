"use client";

import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { Field, inputClass } from "@/components/membros/admin/shared";
import type { WaConfig, WaContato, WaModo } from "@/lib/whatsapp-central/types";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { dataHora, numero, telefone, waApi, type Ambiente } from "./api";
import { CustoDaOperacao } from "./GraficoCusto";
import { Cartao, Etiqueta, VERDE } from "./pecas";

export function ContatosRegras({ onModo }: { onModo: (modo: WaModo) => void }) {
  const [config, setConfig] = useState<WaConfig | null>(null);
  const [contatos, setContatos] = useState<{ contatos: WaContato[]; total: number; pararam: number } | null>(null);
  const [filtro, setFiltro] = useState<"todos" | "pararam">("todos");
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [versaoCusto, setVersaoCusto] = useState(0);
  const [ambiente, setAmbiente] = useState<Ambiente | null>(null);
  const [wabaId, setWabaId] = useState("");
  const [phoneId, setPhoneId] = useState("");
  const [token, setToken] = useState("");
  const [pin, setPin] = useState("");
  const [conectando, setConectando] = useState(false);
  const [confirmar, setConfirmar] = useState<"ativar" | "simulacao" | null>(null);

  useEffect(() => {
    waApi<{ config: WaConfig; ambiente: Ambiente }>("/conexao")
      .then((j) => {
        setConfig(j.config);
        setAmbiente(j.ambiente);
        setWabaId(j.config.waba_id ?? "");
        setPhoneId(j.config.phone_number_id ?? "");
        onModo(j.config.modo);
      })
      .catch((e) => setErro(e instanceof Error ? e.message : "Erro ao carregar"));
  }, [onModo]);

  const carregarContatos = useCallback(async () => {
    try {
      setContatos(await waApi(`/contatos?filtro=${filtro}&busca=${encodeURIComponent(busca)}`));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [filtro, busca]);

  useEffect(() => {
    const t = setTimeout(() => void carregarContatos(), busca ? 350 : 0);
    return () => clearTimeout(t);
  }, [carregarContatos, busca]);

  async function salvar() {
    if (!config) return;
    setOcupado(true);
    try {
      const j = await waApi<{ config: WaConfig }>("/config", "PUT", config);
      setConfig(j.config);
      setVersaoCusto((v) => v + 1);
      toast.success("Regras salvas");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setOcupado(false);
    }
  }

  async function conectar() {
    setConectando(true);
    try {
      const j = await waApi<{ config: WaConfig; ambiente: Ambiente }>("/conexao", "POST", { waba_id: wabaId, phone_number_id: phoneId, token, pin });
      // Só os dados da conexão: as regras que estiverem sendo editadas na tela ficam como estão.
      setConfig((c) => (c ? { ...c, waba_id: j.config.waba_id, phone_number_id: j.config.phone_number_id, tem_token: j.config.tem_token, numero: j.config.numero, nome_verificado: j.config.nome_verificado, qualidade: j.config.qualidade, conectado_em: j.config.conectado_em, provedor: j.config.provedor } : j.config));
      setAmbiente(j.ambiente);
      setToken("");
      setPin("");
      toast.success(`Conectado ao número ${j.config.numero ?? ""}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível conectar");
    } finally {
      setConectando(false);
    }
  }

  async function mudarModo(acao: "ativar" | "simulacao") {
    setConectando(true);
    try {
      const j = await waApi<{ config: WaConfig; limpeza: { canceladas: number; pausadas: number; modelos: number } }>("/conexao", "PATCH", { acao });
      setConfig(j.config);
      onModo(j.config.modo);
      setConfirmar(null);
      toast.success(acao === "ativar" ? "Envio real ligado. Reenvie os modelos para análise e reative as automações." : "De volta à simulação");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível mudar o modo");
    } finally {
      setConectando(false);
    }
  }

  async function alternar(c: WaContato) {
    try {
      await waApi(`/conversas/${c.id}`, "PATCH", { acao: c.opt_out_at ? "reativar" : "parar" });
      await carregarContatos();
      toast.success(c.opt_out_at ? "Contato reativado" : "Contato marcado para não receber");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    }
  }

  if (!config) return erro ? <Cartao className="p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</Cartao> : <div className="lc-card h-56 animate-pulse rounded-2xl" />;
  const num = (chave: keyof WaConfig, min: number, max: number) => (e: React.ChangeEvent<HTMLInputElement>) => setConfig({ ...config, [chave]: Math.min(max, Math.max(min, Number(e.target.value) || min)) });

  return (
    <div className="space-y-4">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Cartao cor={VERDE} brilho={0.14} className="space-y-4 p-5">
          <h2 className="text-sm font-semibold text-[var(--text-title)]">Regras de envio</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Enviar a partir das" hint="Hora cheia, no horário de Fortaleza."><input type="number" min={0} max={23} value={config.hora_inicio} onChange={num("hora_inicio", 0, 23)} className={`${inputClass} w-full`} /></Field>
            <Field label="Até as"><input type="number" min={1} max={24} value={config.hora_fim} onChange={num("hora_fim", 1, 24)} className={`${inputClass} w-full`} /></Field>
            <Field label="Ritmo máximo (por minuto)" hint="Soma de disparos e automações."><input type="number" min={1} max={600} value={config.max_por_minuto} onChange={num("max_por_minuto", 1, 600)} className={`${inputClass} w-full`} /></Field>
            <Field label="Limite por contato (por dia)" hint="Mensagens de disparo e automação. Respostas suas não contam."><input type="number" min={1} max={50} value={config.limite_contato_dia} onChange={num("limite_contato_dia", 1, 50)} className={`${inputClass} w-full`} /></Field>
            <Field label="Quem assina as mensagens" hint="Só para referência da equipe."><input value={config.remetente} onChange={(e) => setConfig({ ...config, remetente: e.target.value })} maxLength={80} placeholder="Ex.: Lancaster, da Genesy" className={`${inputClass} w-full`} /></Field>
            <label className="flex cursor-pointer items-center gap-2 self-end pb-2.5 text-xs text-[var(--text-title)]">
              <input type="checkbox" checked={config.envia_domingo} onChange={(e) => setConfig({ ...config, envia_domingo: e.target.checked })} className="h-4 w-4 accent-emerald-500" />
              Enviar também aos domingos
            </label>
          </div>
          <div className="border-t border-[var(--border)] pt-4">
            <p className="text-xs font-semibold text-[var(--text-title)]">Preço por mensagem entregue (R$)</p>
            <p className="mt-1 text-[11px] leading-4 text-[var(--muted-foreground)]">A Meta não informa o preço pela API. Copie os valores do Brasil da tabela de preços dela para a plataforma estimar o custo dos disparos e do mês.</p>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {([
                ["preco_marketing", "Marketing"],
                ["preco_utilidade", "Utilidade"],
                ["preco_servico", "Atendimento"],
              ] as const).map(([chave, rotulo]) => (
                <Field key={chave} label={rotulo}>
                  <input type="number" min={0} step={0.0001} value={config[chave] ?? ""} onChange={(e) => setConfig({ ...config, [chave]: e.target.value === "" ? null : Number(e.target.value) })} placeholder="0,0000" className={`${inputClass} w-full`} />
                </Field>
              ))}
            </div>
          </div>
          <div className="flex justify-end"><Botao variante="sucesso" tamanho="md" carregando={ocupado} onClick={() => void salvar()}>Salvar regras</Botao></div>
        </Cartao>

        <Cartao cor={config.modo === "simulacao" ? "#f59e0b" : VERDE} brilho={0.16} className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-title)]">API oficial da Meta</h2>
            <Etiqueta tom={config.modo === "ativo" ? "verde" : config.tem_token ? "azul" : "ambar"}>{config.modo === "ativo" ? "Envio real ligado" : config.tem_token ? "Conectada, em simulação" : "Não conectada"}</Etiqueta>
          </div>
          {config.tem_token && (
            <div className="text-xs">
              <div className="flex justify-between gap-3 border-t border-[var(--border)] py-2"><span className="text-[var(--muted-foreground)]">Número</span><span className="text-[var(--text-title)]">{config.numero ?? "–"}</span></div>
              <div className="flex justify-between gap-3 border-t border-[var(--border)] py-2"><span className="text-[var(--muted-foreground)]">Nome verificado</span><span className="truncate text-[var(--text-title)]">{config.nome_verificado || "–"}</span></div>
              <div className="flex justify-between gap-3 border-t border-[var(--border)] py-2"><span className="text-[var(--muted-foreground)]">Qualidade</span><span className="text-[var(--text-title)]">{config.qualidade === "GREEN" ? "Alta" : config.qualidade === "YELLOW" ? "Média" : config.qualidade === "RED" ? "Baixa" : "Sem avaliação"}</span></div>
            </div>
          )}
          <Field label="Identificação da conta do WhatsApp" hint="No app da Meta: WhatsApp › Configuração da API."><input value={wabaId} onChange={(e) => setWabaId(e.target.value.replace(/\D/g, ""))} inputMode="numeric" name="wa-conta-id" autoComplete="off" data-1p-ignore data-lpignore="true" className={`${inputClass} w-full`} /></Field>
          <Field label="Identificação do número de telefone"><input value={phoneId} onChange={(e) => setPhoneId(e.target.value.replace(/\D/g, ""))} inputMode="numeric" name="wa-numero-id" autoComplete="off" data-1p-ignore data-lpignore="true" className={`${inputClass} w-full`} /></Field>
          <Field label="Token de acesso" hint={config.tem_token ? "Já existe um token guardado (cifrado). Preencha só para trocar." : "Token permanente de um usuário do sistema. Fica cifrado no servidor e nunca volta para a tela."}>
            {/* Campo de texto mascarado, e não type="password": com um campo de senha o navegador trata o
                bloco como login e preenche sozinho e-mail e senha salvos. */}
            <input type="text" value={token} onChange={(e) => setToken(e.target.value.trim())} name="wa-token-meta" autoComplete="off" spellCheck={false} data-1p-ignore data-lpignore="true" placeholder={config.tem_token ? "••••••••" : ""} className={`${inputClass} w-full`} style={{ WebkitTextSecurity: "disc" } as React.CSSProperties} />
          </Field>
          <Field label="PIN do número (só na primeira conexão)" hint="Número novo precisa ser registrado na API. Escolha 6 números e guarde: é a verificação em duas etapas dele. Se o número já tiver um PIN, use o mesmo. Não fica salvo na plataforma.">
            <input type="text" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" name="wa-pin-numero" autoComplete="off" data-1p-ignore data-lpignore="true" placeholder="Deixe vazio se o número já envia" className={`${inputClass} w-full`} style={{ WebkitTextSecurity: "disc" } as React.CSSProperties} />
          </Field>
          <Botao tamanho="md" className="w-full" carregando={conectando} disabled={!wabaId || !phoneId || (!token && !config.tem_token) || (pin.length > 0 && pin.length < 6)} onClick={() => void conectar()}>{config.tem_token ? "Testar e salvar a conexão" : "Conectar"}</Botao>
          {ambiente && (!ambiente.tem_segredo_do_app || !ambiente.tem_token_de_verificacao || !ambiente.tem_chave_de_cifra) && (
            <p className="text-[11px] leading-4" style={{ color: "#fcd34d" }}>
              Faltam variáveis no servidor:{!ambiente.tem_chave_de_cifra ? " TOKEN_ENCRYPTION_KEY" : ""}{!ambiente.tem_segredo_do_app ? " WHATSAPP_APP_SECRET" : ""}{!ambiente.tem_token_de_verificacao ? " WHATSAPP_VERIFY_TOKEN" : ""}.
            </p>
          )}
          {ambiente && <p className="break-all text-[11px] leading-4 text-[var(--muted-foreground)]">Endereço do webhook na Meta: {ambiente.webhook_url}</p>}
          {config.tem_token &&
            (config.modo === "ativo" ? (
              <Botao variante="perigo" tamanho="md" className="w-full" disabled={conectando} onClick={() => setConfirmar("simulacao")}>Voltar para a simulação</Botao>
            ) : (
              <Botao variante="sucesso" tamanho="md" className="w-full" disabled={conectando} onClick={() => setConfirmar("ativar")}>Ligar o envio real</Botao>
            ))}
        </Cartao>
      </div>

      <CustoDaOperacao versao={versaoCusto} />

      <Cartao brilho={0} className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-title)]">Contatos</h2>
            <p className="text-[11px] text-[var(--muted-foreground)]">{contatos ? `${numero(contatos.total)} ${filtro === "pararam" ? "pediram para parar" : "contatos"} · ${numero(contatos.pararam)} não recebem` : "Carregando…"}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Botao variante={filtro === "todos" ? "sucesso" : "vidro"} onClick={() => setFiltro("todos")}>Todos</Botao>
            <Botao variante={filtro === "pararam" ? "sucesso" : "vidro"} onClick={() => setFiltro("pararam")}>Pediram para parar</Botao>
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar nome ou número" aria-label="Buscar contato" className={`${inputClass} h-8 w-52 pl-8 text-xs`} />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead>
              <tr className="text-[11px] text-[var(--muted-foreground)]">
                <th className="py-2 pr-3 font-medium">Contato</th>
                <th className="py-2 pr-3 font-medium">Veio de</th>
                <th className="py-2 pr-3 font-medium">Última resposta</th>
                <th className="py-2 pr-3 font-medium">Situação</th>
                <th className="py-2 font-medium" />
              </tr>
            </thead>
            <tbody>
              {contatos?.contatos.length === 0 && (
                <tr><td colSpan={5} className="border-t border-[var(--border)] py-8 text-center text-[var(--muted-foreground)]">Os contatos aparecem aqui quando entram num disparo, numa automação ou escrevem para você.</td></tr>
              )}
              {contatos?.contatos.map((c) => (
                <tr key={c.id} className="border-t border-[var(--border)]">
                  <td className="py-2.5 pr-3"><span className="block font-semibold text-[var(--text-title)]">{c.nome || "Sem nome"}</span><span className="text-[var(--muted-foreground)]">{telefone(c.phone)}</span></td>
                  <td className="py-2.5 pr-3 text-[var(--muted-foreground)]">{c.opt_in_origem ?? "–"}</td>
                  <td className="py-2.5 pr-3 text-[var(--muted-foreground)]">{dataHora(c.last_inbound_at)}</td>
                  <td className="py-2.5 pr-3">{c.opt_out_at ? <Etiqueta tom="vermelho">Não recebe</Etiqueta> : <Etiqueta tom="verde">Recebe</Etiqueta>}</td>
                  <td className="py-2.5 text-right"><Botao variante={c.opt_out_at ? "vidro" : "fantasma"} onClick={() => void alternar(c)}>{c.opt_out_at ? "Reativar" : "Parar de enviar"}</Botao></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Cartao>
      <ConfirmActionModal
        open={confirmar !== null}
        title={confirmar === "ativar" ? "Ligar o envio real?" : "Voltar para a simulação?"}
        description={
          confirmar === "ativar"
            ? "A partir daqui as mensagens chegam de verdade aos leads e a Meta cobra por elas. A fila da simulação é cancelada, as automações ficam pausadas e os modelos voltam a rascunho, para você reenviar à Meta e reativar com calma."
            : "As mensagens deixam de sair de verdade. O que está na fila é cancelado e as automações ficam pausadas."
        }
        confirmLabel={confirmar === "ativar" ? "Ligar o envio real" : "Voltar para a simulação"}
        loading={conectando}
        onCancel={() => setConfirmar(null)}
        onConfirm={() => { if (confirmar) void mudarModo(confirmar); }}
      />
    </div>
  );
}
