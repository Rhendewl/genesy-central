"use client";

import { useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AdminModal } from "@/components/membros/admin/shared";
import { mascaraWhatsapp, type LpMarca, type LpPasta } from "@/lib/lp/types";
import { lpApi } from "./api";
import { CorCampo, Grupo, ImagemCampo, Rotulo, Texto, campo } from "./campos";

const AMOSTRAS = ["#b08d57", "#8a6a3b", "#0e7c66", "#1f4e79", "#7a1f2b", "#e4572e", "#111111", "#ffffff"];

/**
 * Padrão do cliente: o que toda página nova da pasta já traz (marca e
 * integrações), criada pelo painel ou pelo bot. Não altera páginas que já existem.
 */
export function PadraoCliente({ pasta, capiDisponivel, onFechar, onSalvo }: { pasta: LpPasta; capiDisponivel: boolean; onFechar: () => void; onSalvo: (p: LpPasta) => void }) {
  const [marca, setMarca] = useState<LpMarca>(pasta.marca);
  const [pixel, setPixel] = useState(pasta.meta_pixel_id ?? "");
  const [token, setToken] = useState("");
  const [removerToken, setRemoverToken] = useState(false);
  const [webhook, setWebhook] = useState(pasta.webhook_url ?? "");
  const [salvando, setSalvando] = useState(false);
  const m = (parcial: Partial<LpMarca>) => setMarca((a) => ({ ...a, ...parcial }));
  const tokenSalvo = pasta.tem_capi_token && !removerToken;

  async function salvar() {
    setSalvando(true);
    try {
      const corpo: Record<string, unknown> = { marca, meta_pixel_id: pixel, webhook_url: webhook };
      if (removerToken && !token.trim()) corpo.meta_capi_token = "";
      else if (token.trim()) corpo.meta_capi_token = token.trim();
      const json = await lpApi<{ pasta: LpPasta }>(`/pastas/${pasta.id}`, "PATCH", corpo);
      toast.success("Padrão do cliente salvo");
      onSalvo(json.pasta);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <AdminModal
      open
      title={`Padrão de ${pasta.nome}`}
      subtitle="Toda página nova deste cliente já nasce com isto, criada aqui ou pelo bot. As páginas que já existem não mudam."
      onClose={onFechar}
      width="max-w-2xl"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={onFechar}>
            Cancelar
          </Button>
          <Button size="sm" loading={salvando} onClick={() => void salvar()}>
            Salvar padrão
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Grupo titulo="Marca" dica="Aparece no topo e no rodapé das páginas.">
          <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
            <div>
              <Rotulo dica="PNG sem fundo ou SVG">Logomarca</Rotulo>
              <ImagemCampo paginaId={`pasta:${pasta.id}`} valor={marca.logo_url} onChange={(u) => m({ logo_url: u })} proporcao="5 / 2" texto="Enviar logomarca" max={520} contida />
            </div>
            <div className="space-y-4">
              <Texto rotulo="Nome do cliente" valor={marca.cliente_nome} onChange={(v) => m({ cliente_nome: v })} max={80} placeholder={pasta.nome} />
              <label className="block">
                <Rotulo dica="com DDD; vira o botão depois do cadastro">WhatsApp do atendimento</Rotulo>
                <input className={campo} value={mascaraWhatsapp(marca.whatsapp_numero)} inputMode="tel" placeholder="(85) 99999-9999" onChange={(e) => m({ whatsapp_numero: e.target.value.replace(/\D/g, "").slice(0, 13) })} />
              </label>
            </div>
          </div>
        </Grupo>

        <Grupo titulo="Cores da marca" dica="Deixe em “Cores do modelo” para cada página usar a combinação do modelo escolhido.">
          <CorCampo rotulo="Cor de destaque" dica="Traços, ícones, selo e detalhes" valor={marca.cor} onChange={(v) => m(v ? { cor: v } : { cor: "", cor_botao: "", cor_form: "" })} amostras={AMOSTRAS} herda={{ rotulo: "Cores do modelo", cor: "#b08d57" }} />
          {marca.cor && (
            <>
              <CorCampo rotulo="Botões de ação" dica="Botão fixo do celular e chamadas" valor={marca.cor_botao} onChange={(v) => m({ cor_botao: v })} amostras={AMOSTRAS} herda={{ rotulo: "Igual ao destaque", cor: marca.cor }} />
              <CorCampo rotulo="Botão do formulário" dica="O botão que envia o cadastro" valor={marca.cor_form} onChange={(v) => m({ cor_form: v })} amostras={AMOSTRAS} herda={{ rotulo: "Igual aos botões", cor: marca.cor_botao || marca.cor }} />
            </>
          )}
        </Grupo>

        <Grupo titulo="Rodapé" dica="O texto legal que se repete em todas as páginas do cliente.">
          <Texto papel="pequeno" rotulo="Texto legal" dica="razão social, CRECI" valor={marca.rodape} onChange={(v) => m({ rodape: v })} max={600} linhas={2} placeholder="Imagens meramente ilustrativas. Construtora Exemplo Ltda. CRECI 0000-J." />
          <Texto rotulo="Link da política de privacidade" dica="https://" valor={marca.politica_url} onChange={(v) => m({ politica_url: v.trim() })} max={1000} />
        </Grupo>

        <Grupo titulo="Integrações" dica="O pixel da conta de anúncios do cliente e o endereço do CRM dele.">
          <label className="block">
            <Rotulo>ID do pixel do Meta</Rotulo>
            <input className={campo} value={pixel} inputMode="numeric" placeholder="Ex.: 1234567890123456" onChange={(e) => setPixel(e.target.value.replace(/\D/g, "").slice(0, 30))} />
          </label>
          <div>
            <Rotulo dica="opcional, recomendado">Token da API de Conversões</Rotulo>
            {tokenSalvo ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-3 py-2">
                <span className="inline-flex items-center gap-2 text-sm text-[var(--text-title)]">
                  <Check size={14} className="text-emerald-400" /> Token salvo
                </span>
                <button type="button" onClick={() => setRemoverToken(true)} className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] hover:text-[var(--text-title)]">
                  <Trash2 size={12} /> Trocar ou remover
                </button>
              </div>
            ) : (
              <input className={campo} type="password" autoComplete="off" value={token} disabled={!capiDisponivel} placeholder={capiDisponivel ? "Cole o token gerado no Gerenciador de Eventos" : "Indisponível: falta a chave de criptografia no servidor"} onChange={(e) => setToken(e.target.value)} />
            )}
          </div>
          <label className="block">
            <Rotulo dica="https://">Webhook do CRM do cliente</Rotulo>
            <input className={campo} value={webhook} maxLength={1000} placeholder="https://crm-do-cliente.com/webhook/leads" onChange={(e) => setWebhook(e.target.value.trim())} />
          </label>
        </Grupo>
      </div>
    </AdminModal>
  );
}
