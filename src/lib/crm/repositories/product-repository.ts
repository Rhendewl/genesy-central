import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeProductName, productKey, type CrmProduct } from "@/lib/crm/sale";

/** Escapa curingas do ILIKE para que o nome seja comparado literalmente. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export class ProductRepository {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  constructor(private readonly db: SupabaseClient<any, any, any>) {}

  async findById(productId: string): Promise<CrmProduct | null> {
    const { data } = await this.db
      .from("crm_products")
      .select("id, name")
      .eq("id", productId)
      .maybeSingle();
    return (data as CrmProduct | null) ?? null;
  }

  async findByName(name: string): Promise<CrmProduct | null> {
    const clean = normalizeProductName(name);
    if (!clean) return null;
    const { data } = await this.db
      .from("crm_products")
      .select("id, name")
      .ilike("name", escapeLike(clean))
      .limit(5);
    const key = productKey(clean);
    return ((data ?? []) as CrmProduct[]).find((product) => productKey(product.name) === key) ?? null;
  }

  /** Devolve o produto com esse nome, criando-o na primeira vez (como etiquetas). */
  async findOrCreate(name: string): Promise<{ product: CrmProduct; created: boolean }> {
    const clean = normalizeProductName(name);
    if (!clean) throw new Error("PRODUCT_NAME_REQUIRED");

    const existing = await this.findByName(clean);
    if (existing) return { product: existing, created: false };

    const { data, error } = await this.db
      .from("crm_products")
      .insert({ name: clean })
      .select("id, name")
      .single();

    if (error) {
      // Outra pessoa criou o mesmo produto ao mesmo tempo: usa o que ficou salvo.
      if (error.code === "23505") {
        const raced = await this.findByName(clean);
        if (raced) return { product: raced, created: false };
      }
      throw new Error(error.message);
    }
    return { product: data as CrmProduct, created: true };
  }
}
