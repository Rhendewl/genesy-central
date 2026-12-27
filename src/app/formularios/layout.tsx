import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";

export default function FormulariosLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="module-shell-bg"
      style={{
        margin:               12,
        minHeight:            "var(--modulo-altura)",
        borderRadius:         20,
        // "clip" recorta igual a "hidden", mas não prende as faixas fixas (sticky) das telas.
        overflow:             "clip",
      }}
    >
      <AdministrativeAccessGate>{children}</AdministrativeAccessGate>
    </div>
  );
}
