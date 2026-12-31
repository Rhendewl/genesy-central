import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import { AvisoDePausa } from "@/components/usuarios/AvisoDePausa";
import { AcoesDaPausa } from "./AcoesDaPausa";

export const dynamic = "force-dynamic";

/** Única tela que uma pessoa pausada vê: o aviso escolhido em Configurações → Usuários. */
export default async function AcessoPausadoPage() {
  const supabase = await createServerSupabaseClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/auth");
  const { data } = await supabase
    .from("user_profiles").select("pausa_titulo, pausa_mensagem")
    .eq("auth_user_id", user.id).not("pausado_em", "is", null).limit(1).maybeSingle();

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="lc-glass w-full max-w-md rounded-3xl p-7 sm:p-9">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/genesy-logo.svg" alt="Genesy" className="mx-auto mb-8 h-7 w-auto select-none" draggable={false} />
        <AvisoDePausa
          titulo={data?.pausa_titulo ?? "Seu acesso está pausado"}
          mensagem={data?.pausa_mensagem ?? "Fale com a Genesy para liberar sua entrada."}
        />
        <AcoesDaPausa />
      </div>
    </div>
  );
}
