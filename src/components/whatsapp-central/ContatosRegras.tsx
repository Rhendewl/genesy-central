"use client";

import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/lp/admin/ui";
import { Field, inputClass } from "@/components/membros/admin/shared";
import type { WaConfig, WaContato, WaModo } from "@/lib/whatsapp-central/types";
import { dataHora, numero, telefone, waApi } from "./api";
import { Cartao, Etiqueta, VERDE } from "./pecas";

export function ContatosRegras({ onModo }: { onModo: (modo: WaModo) => void }) {
  const [config, setConfig] = useState<WaConfig | null>(null);
  const [contatos, setContatos] = useState<{ contatos: WaContato[]; total: number; pararam: number } | null>(null);
  const [filtro, setFiltro] = useState<"todos" | "pararam">("todos");
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    waApi<{ config: WaConfig }>("/config")
      .then((j) => {
        setConfig(j.config);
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
      toast.success("Regras salvas");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setOcupado(false);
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
          <div className="flex justify-end"><Botao variante="sucesso" tamanho="md" carregando={ocupado} onClick={() => void salvar()}>Salvar regras</Botao></div>
        </Cartao>

        <Cartao cor={config.modo === "simulacao" ? "#f59e0b" : VERDE} brilho={0.16} className="space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--text-title)]">Número e API</h2>
            <Etiqueta tom={config.modo === "simulacao" ? "ambar" : "verde"}>{config.modo === "simulacao" ? "Simulação" : "Conectado"}</Etiqueta>
          </div>
          <p className="text-xs leading-5 text-[var(--muted-foreground)]">
            {config.modo === "simulacao"
              ? "A API oficial do WhatsApp ainda não foi conectada. Até lá, tudo roda em simulação: as mensagens passam pela fila e pelas regras e ficam marcadas como simuladas, sem chegar a ninguém."
              : `Número conectado: ${config.numero ?? "–"}`}
          </p>
          <div className="space-y-0 text-xs">
            {[
              ["Fora da janela de 24h", "Só modelo aprovado"],
              ["Pedido de parar", "Bloqueia tudo na hora"],
              ["Atendimento assumido", "Pausa as automações"],
              ["Resposta do lead", "Encerra a sequência"],
            ].map(([a, b]) => (
              <div key={a} className="flex justify-between gap-3 border-t border-[var(--border)] py-2.5"><span className="text-[var(--muted-foreground)]">{a}</span><span className="text-right text-[var(--text-title)]">{b}</span></div>
            ))}
          </div>
        </Cartao>
      </div>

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
    </div>
  );
}
