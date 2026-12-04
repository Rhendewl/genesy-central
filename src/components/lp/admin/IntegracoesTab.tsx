"use client";

import { useState } from "react";
import { Check, Copy, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Bloco } from "@/components/aovivo/admin/ui";
import type { LpPagina } from "@/lib/lp/types";
import { lpApi, type PaginaCompleta } from "./api";
import { Rotulo, campo } from "./campos";

export interface Integracoes {
  meta_pixel_id: string;
  /** Token novo digitado agora (o salvo nunca volta do servidor). */
  meta_capi_token: string;
  remover_token: boolean;
  meta_test_event_code: string;
  webhook_url: string;
  crm_stage_id: string;
}

interface Props {
  pagina: LpPagina;
  dados: PaginaCompleta;
  valor: Integracoes;
  onChange: (parcial: Partial<Integracoes>) => void;
  slug: string;
  onSlug: (slug: string) => void;
  pastaId: string;
  onPasta: (id: string) => void;
  sujo: boolean;
  onExcluir: () => void;
}

export function IntegracoesTab({ pagina, dados, valor, onChange, slug, onSlug, pastaId, onPasta, sujo, onExcluir }: Props) {
  const [testando, setTestando] = useState(false);
  const [teste, setTeste] = useState<{ ok: boolean; codigo: number | null; erro: string | null; corpo: unknown } | null>(null);
  const pipeline = dados.pipelines.find((p) => p.crm_stages.some((s) => s.id === valor.crm_stage_id)) ?? null;
  const [pipelineId, setPipelineId] = useState(pipeline?.id ?? "");
  const etapas = (dados.pipelines.find((p) => p.id === pipelineId)?.crm_stages ?? []).filter((s) => s.is_active).sort((a, b) => a.order_index - b.order_index);
  const tokenSalvo = pagina.tem_capi_token && !valor.remover_token;

  async function testar() {
    setTestando(true);
    setTeste(null);
    try {
      setTeste(await lpApi(`/paginas/${pagina.id}/webhook-teste`, "POST", {}));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível testar");
    } finally {
      setTestando(false);
    }
  }

  const copiar = (texto: string, aviso: string) => {
    void navigator.clipboard.writeText(texto);
    toast.success(aviso);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Bloco titulo="Pixel do Meta" descricao="A página dispara PageView ao abrir e Lead no cadastro. Use o pixel da conta de anúncios do cliente.">
          <div className="space-y-4">
            <label className="block">
              <Rotulo>ID do pixel</Rotulo>
              <input className={campo} value={valor.meta_pixel_id} inputMode="numeric" placeholder="Ex.: 1234567890123456" onChange={(e) => onChange({ meta_pixel_id: e.target.value.replace(/\D/g, "").slice(0, 30) })} />
            </label>
            <div>
              <Rotulo dica="opcional, recomendado">Token da API de Conversões</Rotulo>
              {tokenSalvo ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-3 py-2">
                  <span className="inline-flex items-center gap-2 text-sm text-[var(--text-title)]">
                    <Check size={14} className="text-emerald-400" /> Token salvo
                  </span>
                  <button type="button" onClick={() => onChange({ remover_token: true, meta_capi_token: "" })} className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] hover:text-[var(--text-title)]">
                    <Trash2 size={12} /> Trocar ou remover
                  </button>
                </div>
              ) : (
                <input className={campo} type="password" autoComplete="off" value={valor.meta_capi_token} disabled={!dados.capi_disponivel} placeholder={dados.capi_disponivel ? "Cole o token gerado no Gerenciador de Eventos" : "Indisponível: falta a chave de criptografia no servidor"} onChange={(e) => onChange({ meta_capi_token: e.target.value })} />
              )}
              <p className="mt-1.5 text-[11px] leading-4 text-[var(--muted-foreground)]">
                Com o token, o Lead também é enviado pelo servidor, com o mesmo identificador do navegador. O Meta conta uma vez só e não perde o cadastro de quem usa bloqueador de anúncio. Gere em Gerenciador de Eventos › Configurações › API de Conversões.
              </p>
            </div>
            <label className="block">
              <Rotulo dica="só durante o teste">Código de evento de teste</Rotulo>
              <input className={campo} value={valor.meta_test_event_code} maxLength={40} placeholder="TEST12345" onChange={(e) => onChange({ meta_test_event_code: e.target.value.trim() })} />
            </label>
          </div>
        </Bloco>

        <Bloco titulo="Webhook para o CRM do cliente" descricao="Cada cadastro é enviado na hora, em JSON, para o endereço abaixo. Se o CRM estiver fora do ar, a plataforma tenta de novo sozinha por 48 horas.">
          <div className="space-y-4">
            <label className="block">
              <Rotulo dica="https://">Endereço do webhook</Rotulo>
              <input className={campo} value={valor.webhook_url} maxLength={1000} placeholder="https://crm-do-cliente.com/webhook/leads" onChange={(e) => onChange({ webhook_url: e.target.value.trim() })} />
            </label>
            {pagina.webhook_segredo && pagina.webhook_url && (
              <div>
                <Rotulo dica="opcional, para o CRM conferir a origem">Segredo da assinatura</Rotulo>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-xl border border-[var(--border)] px-3 py-2.5 text-xs text-[var(--text-title)]">{pagina.webhook_segredo}</code>
                  <button type="button" className="lc-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs" onClick={() => copiar(pagina.webhook_segredo ?? "", "Segredo copiado")}>
                    <Copy size={13} /> Copiar
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] leading-4 text-[var(--muted-foreground)]">Cada envio leva o cabeçalho X-Genesy-Signature com o HMAC-SHA256 do corpo, feito com esse segredo.</p>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={testando || sujo || !pagina.webhook_url} onClick={() => void testar()} className="lc-btn inline-flex items-center gap-1.5 px-3 py-2 text-xs disabled:opacity-40">
                <Send size={13} /> {testando ? "Enviando…" : "Enviar lead de teste"}
              </button>
              {sujo ? <span className="text-[11px] text-[var(--muted-foreground)]">Salve as alterações para testar.</span> : !pagina.webhook_url ? <span className="text-[11px] text-[var(--muted-foreground)]">Salve um endereço para testar.</span> : null}
            </div>
            {teste && (
              <div className="space-y-2 rounded-xl border px-3 py-2.5 text-xs" style={{ borderColor: teste.ok ? "rgba(52,211,153,.35)" : "rgba(248,113,113,.4)" }}>
                <p className="font-semibold" style={{ color: teste.ok ? "#34d399" : "#f87171" }}>
                  {teste.ok ? `O CRM recebeu o teste (resposta ${teste.codigo}).` : (teste.erro ?? "O teste falhou.")}
                </p>
                <details>
                  <summary className="cursor-pointer text-[var(--muted-foreground)]">Ver o que foi enviado</summary>
                  <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-[var(--hover)] p-3 text-[11px] leading-5 text-[var(--text-title)]">{JSON.stringify(teste.corpo, null, 2)}</pre>
                </details>
              </div>
            )}
          </div>
        </Bloco>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Bloco titulo="CRM da Genesy" descricao="Opcional. Além do webhook, o cadastro vira lead numa etapa do seu CRM, com as respostas e a campanha de origem.">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <Rotulo>Funil</Rotulo>
              <select
                className={campo}
                value={pipelineId}
                onChange={(e) => {
                  setPipelineId(e.target.value);
                  onChange({ crm_stage_id: "" });
                }}
              >
                <option value="">Não enviar</option>
                {dados.pipelines.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <Rotulo>Etapa</Rotulo>
              <select className={campo} value={valor.crm_stage_id} disabled={!pipelineId} onChange={(e) => onChange({ crm_stage_id: e.target.value })}>
                <option value="">Escolha a etapa</option>
                {etapas.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Bloco>

        <Bloco titulo="Endereço e pasta" descricao="Trocar o endereço de uma página no ar quebra os links que já estão nos anúncios.">
          <div className="space-y-4">
            <label className="block">
              <Rotulo>Endereço</Rotulo>
              <div className="flex items-center rounded-xl border border-[var(--border)] pl-3 focus-within:border-[var(--text-title)]">
                <span className="shrink-0 text-xs text-[var(--muted-foreground)]">lp.genesycompany.com/</span>
                <input className="h-10 w-full bg-transparent px-1 text-sm text-[var(--text-title)] outline-none" value={slug} maxLength={60} onChange={(e) => onSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} />
              </div>
            </label>
            <label className="block">
              <Rotulo>Cliente</Rotulo>
              <select className={campo} value={pastaId} onChange={(e) => onPasta(e.target.value)}>
                {dados.pastas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Bloco>
      </div>

      <button type="button" onClick={onExcluir} className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-red-400 transition hover:bg-red-500/10">
        <Trash2 size={13} /> Excluir página
      </button>
    </div>
  );
}
