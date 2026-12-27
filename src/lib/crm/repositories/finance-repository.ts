import type { SupabaseClient } from "@supabase/supabase-js";
import type { RevenueInstallment, SaleBilling } from "@/lib/crm/sale";

export interface SaleRevenueParams {
  leadId: string;
  clientId: string;
  clientName: string;
  productId: string;
  productName: string;
  billing: SaleBilling;
  installments: RevenueInstallment[];
}

/**
 * Receitas do Financeiro (tabela revenues) criadas a partir de uma venda do
 * CRM. Cada receita guarda o lead e o produto de origem, o que evita lançar a
 * mesma venda duas vezes e permite ao Gideon cruzar CRM e Financeiro.
 * user_id é preenchido pelo trigger auto_set_owner_id (dono da conta).
 */
export class FinanceRepository {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(private readonly db: SupabaseClient<any, any, any>, private readonly ownerId?: string) {}

  /** true quando a venda deste lead já tem receitas ativas no Financeiro. */
  async hasActiveSaleRevenues(leadId: string): Promise<boolean> {
    const { data, error } = await this.db
      .from("revenues")
      .select("id")
      .eq("lead_id", leadId)
      .neq("status", "cancelado")
      .limit(1);
    if (error) throw new Error(error.message);
    return (data ?? []).length > 0;
  }

  async createSaleRevenues(params: SaleRevenueParams): Promise<number> {
    const recurring = params.billing === "mensal";
    const rows = params.installments.map((installment) => ({
      ...(this.ownerId ? { user_id: this.ownerId } : {}),
      type: recurring ? "mensalidade" : "outro",
      description: recurring
        ? `${params.productName} · ${params.clientName} (${installment.index}/${installment.total})`
        : `${params.productName} · ${params.clientName}`,
      amount: installment.amount,
      date: installment.dueDate,
      due_date: installment.dueDate,
      paid_date: null,
      payment_method: "pix",
      status: "pendente",
      is_recurring: recurring,
      notes: "Lançada pelo CRM ao registrar a venda.",
      client_id: params.clientId,
      lead_id: params.leadId,
      crm_product_id: params.productId,
    }));
    const { data, error } = await this.db.from("revenues").insert(rows).select("id");
    if (error) throw new Error(error.message);
    return (data ?? []).length;
  }
}
