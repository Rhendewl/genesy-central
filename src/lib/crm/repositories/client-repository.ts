import type { SupabaseClient } from "@supabase/supabase-js";
import { CLIENT_NAME_MAX, normalizeName } from "@/lib/crm/sale";

export interface SaleClient {
  id: string;
  name: string;
}

/** Dados do novo cliente, vindos do lead e da venda. */
export interface NewSaleClient {
  name: string;
  companyType: "imobiliaria" | "construtora" | "corretor" | "outro";
  monthlyFee: number;
  contractStart: string;
  contractEnd: string | null;
  paymentDay: number;
  contactName: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

const key = (name: string) => normalizeName(name, CLIENT_NAME_MAX).toLocaleLowerCase("pt-BR");

/**
 * Clientes da agência (agency_clients) usados pela venda do CRM. Escolher um
 * existente só liga a venda; um nome novo é cadastrado com os dados do lead.
 * user_id é preenchido pelo trigger auto_set_owner_id (dono da conta).
 */
export class ClientRepository {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(private readonly db: SupabaseClient<any, any, any>, private readonly ownerId?: string) {}

  /** Com a chave do servidor não há regra do banco: o dono da conta filtra aqui. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private daConta(consulta: any) { return this.ownerId ? consulta.eq("user_id", this.ownerId) : consulta; }

  async findById(clientId: string): Promise<SaleClient | null> {
    const { data } = await this.daConta(this.db.from("agency_clients").select("id, name").eq("id", clientId)).maybeSingle();
    return (data as SaleClient | null) ?? null;
  }

  async findByName(name: string): Promise<SaleClient | null> {
    const clean = normalizeName(name, CLIENT_NAME_MAX);
    if (!clean) return null;
    const { data } = await this.daConta(this.db
      .from("agency_clients")
      .select("id, name")
      .ilike("name", escapeLike(clean)))
      .limit(5);
    return ((data ?? []) as SaleClient[]).find((client) => key(client.name) === key(clean)) ?? null;
  }

  async findOrCreate(input: NewSaleClient): Promise<{ client: SaleClient; created: boolean }> {
    const name = normalizeName(input.name, CLIENT_NAME_MAX);
    if (!name) throw new Error("CLIENT_NAME_REQUIRED");
    const existing = await this.findByName(name);
    if (existing) return { client: existing, created: false };

    const { data, error } = await this.db
      .from("agency_clients")
      .insert({
        ...(this.ownerId ? { user_id: this.ownerId } : {}),
        name,
        company_type: input.companyType,
        status: "ativo",
        monthly_fee: input.monthlyFee,
        contract_start: input.contractStart,
        contract_end: input.contractEnd,
        payment_day: input.paymentDay,
        contact_name: input.contactName,
        contact_phone: input.contactPhone,
        contact_email: input.contactEmail,
        notes: "Cadastrado pelo CRM ao registrar a venda.",
      })
      .select("id, name")
      .single();
    if (error) throw new Error(error.message);
    return { client: data as SaleClient, created: true };
  }
}
