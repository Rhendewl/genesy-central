"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import type { CrmProduct } from "@/lib/crm/sale";

const CHANGED_EVENT = "crm_products-changed";

/** Avisa as telas abertas que o catálogo mudou (ex.: produto criado numa venda). */
export function notifyCrmProductsChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(CHANGED_EVENT));
}

/**
 * Catálogo de produtos vendidos da conta. A criação acontece no servidor, junto
 * com a venda: o primeiro uso de um nome cria o produto, os próximos selecionam.
 */
export function useCrmProducts(enabled = true) {
  const supabase = getSupabaseClient();
  const [products, setProducts] = useState<CrmProduct[]>([]);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  const fetchProducts = useCallback(async () => {
    const { data, error: queryError } = await supabase
      .from("crm_products")
      .select("id, name, created_at")
      .order("name");
    setProducts(queryError ? [] : ((data ?? []) as CrmProduct[]));
    setError(queryError?.message ?? null);
    setIsLoading(false);
  }, [supabase]);

  useEffect(() => {
    if (!enabled) return;
    void fetchProducts();
    const refresh = () => { void fetchProducts(); };
    window.addEventListener(CHANGED_EVENT, refresh);
    return () => window.removeEventListener(CHANGED_EVENT, refresh);
  }, [enabled, fetchProducts]);

  return { products, isLoading, error, refresh: fetchProducts };
}
