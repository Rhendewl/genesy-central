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
