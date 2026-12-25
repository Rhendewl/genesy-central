import { ModuleAccessGate } from "@/components/layout/ModuleAccessGate";
import { MarketingSubNav } from "@/components/marketing/MarketingSubNav";
import { MarketingSubmoduleGate } from "@/components/marketing/MarketingSubmoduleGate";
import { MarketingProvider } from "@/context/MarketingContext";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <ModuleAccessGate module="marketing">
      <div
        className="marketing-shell module-shell-bg m-0 min-h-[100dvh] overflow-clip border-y sm:m-3 sm:min-h-[calc(100dvh-24px)] sm:rounded-[20px] sm:border"
      >
        <MarketingProvider>
          <MarketingSubNav />
          <MarketingSubmoduleGate>{children}</MarketingSubmoduleGate>
        </MarketingProvider>
      </div>
    </ModuleAccessGate>
  );
}
