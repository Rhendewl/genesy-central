import { LockKeyhole } from "lucide-react";

/** O aviso que a pessoa pausada vê. A mesma peça serve à página e à prévia da janela de pausa. */
export function AvisoDePausa({ titulo, mensagem, compacto = false }: { titulo: string; mensagem: string; compacto?: boolean }) {
  return (
    <div className="flex flex-col items-center text-center">
      <span
        className={`grid shrink-0 place-items-center rounded-full border ${compacto ? "h-10 w-10" : "h-14 w-14"}`}
        style={{ background: "rgba(251,191,36,0.10)", borderColor: "rgba(251,191,36,0.25)", color: "#fbbf24" }}
      >
        <LockKeyhole size={compacto ? 17 : 23} strokeWidth={1.75} />
      </span>
      <h1 className={`w-full break-words font-bold text-[var(--text-title)] ${compacto ? "mt-3 text-[15px]" : "mt-5 text-xl"}`} style={{ letterSpacing: "-0.01em" }}>
        {titulo}
      </h1>
      <p className={`w-full whitespace-pre-line break-words text-[var(--text-body)] ${compacto ? "mt-1.5 text-xs leading-5" : "mt-2.5 text-sm leading-6"}`}>
        {mensagem}
      </p>
    </div>
  );
}
