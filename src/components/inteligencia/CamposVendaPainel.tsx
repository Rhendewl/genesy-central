"use client";

import { ChipToggle, FormField, FormSection } from "@/components/ui/FormControls";
import { Input } from "@/components/ui/input";
import { bairrosDaCidade } from "@/lib/inteligencia/bairros";
import {
  CANAIS, CIDADES_IMOVEL, COMPOSICOES, ESTAGIOS, FINALIDADES, MOTIVOS, PAGAMENTOS, TIPOLOGIAS, UFS,
  type CamposInteligenciaVenda, type OpcaoCampo,
} from "@/lib/inteligencia/campos-venda";

const controlClass = "lc-form-control min-h-11 rounded-xl px-3 text-sm";

type Valor = Partial<CamposInteligenciaVenda>;

function Escolha<T extends string>({ rotulo, opcoes, valor, onChange, opcional }: { rotulo: string; opcoes: OpcaoCampo<T>[]; valor: T | null | undefined; onChange: (value: T | null) => void; opcional?: boolean }) {
  return (
    <div role="group" aria-label={rotulo}>
      <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-title)]">
        {rotulo}
        {opcional && <span className="font-normal text-[var(--muted-foreground)]">· opcional</span>}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {opcoes.map((opcao) => (
          <ChipToggle key={opcao.value} checked={valor === opcao.value} onChange={(on) => onChange(on ? opcao.value : null)}>{opcao.label}</ChipToggle>
        ))}
      </div>
    </div>
  );
}

/**
 * Bloco "Imóvel e comprador" do cadastro de venda no VGV. Os dados alimentam a
 * Inteligência Imobiliária; nenhum identifica o comprador.
 */
export function CamposVendaPainel({ value, onChange, firstStep }: { value: Valor; onChange: (next: Valor) => void; firstStep: number }) {
  const set = <K extends keyof CamposInteligenciaVenda>(key: K, next: CamposInteligenciaVenda[K] | null) => onChange({ ...value, [key]: next });
  const sugestoes = bairrosDaCidade(value.property_city);
  return (
    <>
      <FormSection step={firstStep} title="Imóvel" description="O que foi vendido e onde. Alimenta a Inteligência Imobiliária.">
        <div className="space-y-3">
          <Escolha rotulo="Tipologia" opcoes={TIPOLOGIAS} valor={value.property_type} onChange={(v) => set("property_type", v)} />
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField label="Cidade do imóvel" htmlFor="vgv-city">
              <Input id="vgv-city" list="vgv-city-list" maxLength={80} placeholder="João Pessoa" value={value.property_city ?? ""} onChange={(e) => set("property_city", e.target.value || null)} className={controlClass} />
              <datalist id="vgv-city-list">{CIDADES_IMOVEL.map((c) => <option key={c} value={c} />)}</datalist>
            </FormField>
            <FormField label="Bairro" htmlFor="vgv-neighborhood">
              <Input id="vgv-neighborhood" list="vgv-neighborhood-list" maxLength={120} placeholder="Ex.: Altiplano Cabo Branco" value={value.neighborhood ?? ""} onChange={(e) => set("neighborhood", e.target.value || null)} className={controlClass} />
              <datalist id="vgv-neighborhood-list">{sugestoes.map((b) => <option key={b} value={b} />)}</datalist>
            </FormField>
            <FormField label="Área privativa (m²)" htmlFor="vgv-area" optional>
              <Input id="vgv-area" type="number" inputMode="decimal" min={1} step="0.01" placeholder="Ex.: 68" value={value.private_area_m2 ?? ""} onChange={(e) => set("private_area_m2", e.target.value === "" ? null : Number(e.target.value))} className={controlClass} />
            </FormField>
          </div>
          <Escolha rotulo="Estágio da obra" opcoes={ESTAGIOS} valor={value.construction_stage} onChange={(v) => set("construction_stage", v)} />
        </div>
      </FormSection>

      <FormSection step={firstStep + 1} title="Comprador" description="Só o perfil: sem nome, CPF ou contato.">
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_96px_1fr]">
            <FormField label="Cidade onde mora" htmlFor="vgv-buyer-city">
              <Input id="vgv-buyer-city" maxLength={120} placeholder="Ex.: São Paulo" value={value.buyer_city ?? ""} onChange={(e) => set("buyer_city", e.target.value || null)} className={controlClass} />
            </FormField>
            <FormField label="UF" htmlFor="vgv-buyer-state">
              <select id="vgv-buyer-state" value={value.buyer_state ?? ""} onChange={(e) => set("buyer_state", e.target.value || null)} className={controlClass}>
                <option value="">—</option>
                {UFS.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
              </select>
            </FormField>
            <FormField label="País, se mora fora" htmlFor="vgv-buyer-country" optional>
              <Input id="vgv-buyer-country" maxLength={80} placeholder="Ex.: Portugal" value={value.buyer_country && value.buyer_country !== "Brasil" ? value.buyer_country : ""} onChange={(e) => set("buyer_country", e.target.value || null)} className={controlClass} />
            </FormField>
          </div>
          <Escolha rotulo="Para que comprou" opcoes={FINALIDADES} valor={value.purchase_purpose} onChange={(v) => set("purchase_purpose", v)} />
          <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
            <FormField label="Idade" htmlFor="vgv-buyer-age" optional>
              <Input id="vgv-buyer-age" type="number" inputMode="numeric" min={18} max={110} placeholder="Ex.: 42" value={value.buyer_age ?? ""} onChange={(e) => set("buyer_age", e.target.value === "" ? null : Number(e.target.value))} className={controlClass} />
            </FormField>
            <Escolha rotulo="Com quem vai usar o imóvel" opcoes={COMPOSICOES} valor={value.household} onChange={(v) => set("household", v)} opcional />
          </div>
          <Escolha rotulo="Forma de pagamento" opcoes={PAGAMENTOS} valor={value.payment_method} onChange={(v) => set("payment_method", v)} />
          <FormField label="Entrada (% do valor)" htmlFor="vgv-down-payment" optional className="sm:max-w-[200px]">
            <Input id="vgv-down-payment" type="number" inputMode="decimal" min={0} max={100} step="0.1" placeholder="Ex.: 20" value={value.down_payment_percentage ?? ""} onChange={(e) => set("down_payment_percentage", e.target.value === "" ? null : Number(e.target.value))} className={controlClass} />
          </FormField>
          <Escolha rotulo="Por onde o comprador chegou" opcoes={CANAIS} valor={value.lead_channel} onChange={(v) => set("lead_channel", v)} />
          <Escolha rotulo="O que mais pesou na decisão" opcoes={MOTIVOS} valor={value.purchase_reason} onChange={(v) => set("purchase_reason", v)} opcional />
        </div>
      </FormSection>
    </>
  );
}
