import { WorkspaceSubNav } from "@/components/workspace/WorkspaceSubNav";
import { WorkspaceMemberSwitcher } from "@/components/workspace/WorkspaceMemberSwitcher";
import { WorkspaceViewingBanner } from "@/components/workspace/WorkspaceViewingBanner";
import { WorkspaceViewingProvider } from "@/context/WorkspaceViewingContext";
import "@/components/workspace/workspace-mobile.css";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="module-shell-bg workspace-module"
      style={{
        margin:       12,
        minHeight:    "var(--modulo-altura)",
        borderRadius: 20,
        // "clip" recorta igual a "hidden", mas não prende as faixas fixas (sticky) das telas.
        overflow:     "clip",
        background: "rgba(10,10,10,.10)",
        backdropFilter:       "blur(24px) saturate(160%)",
        WebkitBackdropFilter: "blur(24px) saturate(160%)",
        border: "1px solid var(--glass-border)",
        boxShadow:            "0 12px 40px rgba(0,0,0,.18)",
      }}
    >
      <WorkspaceViewingProvider>
        <WorkspaceSubNav rightSlot={<WorkspaceMemberSwitcher />} />
        <WorkspaceViewingBanner />
        {children}
      </WorkspaceViewingProvider>
    </div>
  );
}
