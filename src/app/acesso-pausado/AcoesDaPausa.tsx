"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getSupabaseClient } from "@/lib/supabase";

export function AcoesDaPausa() {
  const [ocupado, setOcupado] = useState<"verificar" | "sair" | null>(null);
  const [aindaPausado, setAindaPausado] = useState(false);

  async function liberado() {
    const supabase = getSupabaseClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) return true; // a página de login decide
    const { data } = await supabase.from("user_profiles").select("is_active").eq("auth_user_id", session.user.id);
    return (data ?? []).some((perfil) => perfil.is_active);
  }

  // Voltou para o app depois de resolver: entra sozinho se o acesso já foi liberado.
  useEffect(() => {
    const conferir = () => {
      if (document.visibilityState === "visible") void liberado().then((ok) => { if (ok) window.location.replace("/"); });
    };
    document.addEventListener("visibilitychange", conferir);
    return () => document.removeEventListener("visibilitychange", conferir);
  }, []);

  async function verificar() {
    setOcupado("verificar");
    setAindaPausado(false);
    if (await liberado()) { window.location.replace("/"); return; }
    setAindaPausado(true);
    setOcupado(null);
  }

  async function sair() {
    setOcupado("sair");
    await getSupabaseClient().auth.signOut({ scope: "local" });
    window.location.replace("/auth");
  }

  return (
    <div className="mt-8 flex flex-col gap-2 [&>button]:w-full">
      <Button type="button" variant="primary" onClick={() => void verificar()} disabled={ocupado !== null}>
        {ocupado === "verificar" && <Loader2 size={15} className="animate-spin" />}
        Verificar novamente
      </Button>
      <Button type="button" variant="outline" onClick={() => void sair()} disabled={ocupado !== null}>Sair da conta</Button>
      <p role="status" className="min-h-5 pt-1 text-center text-xs text-[var(--muted-foreground)]">{aindaPausado ? "Seu acesso ainda está pausado." : ""}</p>
    </div>
  );
}
