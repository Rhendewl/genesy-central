"use client";

import { motion } from "framer-motion";
import type { ComponentType, SVGProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Binoculars, CalendarDays, MapPinned, PanelsTopLeft, Plug } from "lucide-react";
import { cn } from "@/lib/utils";
import { useGlobalStore } from "@/store";
import { useMarketingAccess } from "@/hooks/useMarketingAccess";

function MetaGlyph({ size = 16, ...props }: SVGProps<SVGSVGElement> & { size?: string | number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
      <path d="M6.915 4.03c-1.968 0-3.683 1.28-4.871 3.113C.704 9.208 0 11.883 0 14.449c0 .706.07 1.369.21 1.973a6.624 6.624 0 0 0 .265.86 5.297 5.297 0 0 0 .371.761c.696 1.159 1.818 1.927 3.593 1.927 1.497 0 2.633-.671 3.965-2.444.76-1.012 1.144-1.626 2.663-4.32l.756-1.339.186-.325c.061.1.121.196.183.3l2.152 3.595c.724 1.21 1.665 2.556 2.47 3.314 1.046.987 1.992 1.22 3.06 1.22 1.075 0 1.876-.355 2.455-.843a3.743 3.743 0 0 0 .81-.973c.542-.939.861-2.127.861-3.745 0-2.72-.681-5.357-2.084-7.45-1.282-1.912-2.957-2.93-4.716-2.93-1.047 0-2.088.467-3.053 1.308-.652.57-1.257 1.29-1.82 2.05-.69-.875-1.335-1.547-1.958-2.056-1.182-.966-2.315-1.303-3.454-1.303zm10.16 2.053c1.147 0 2.188.758 2.992 1.999 1.132 1.748 1.647 4.195 1.647 6.4 0 1.548-.368 2.9-1.839 2.9-.58 0-1.027-.23-1.664-1.004-.496-.601-1.343-1.878-2.832-4.358l-.617-1.028a44.908 44.908 0 0 0-1.255-1.98c.07-.109.141-.224.211-.327 1.12-1.667 2.118-2.602 3.358-2.602zm-10.201.553c1.265 0 2.058.791 2.675 1.446.307.327.737.871 1.234 1.579l-1.02 1.566c-.757 1.163-1.882 3.017-2.837 4.338-1.191 1.649-1.81 1.817-2.486 1.817-.524 0-1.038-.237-1.383-.794-.263-.426-.464-1.13-.464-2.046 0-2.221.63-4.535 1.66-6.088.454-.687.964-1.226 1.533-1.533a2.264 2.264 0 0 1 1.088-.285z" />
    </svg>
  );
}

type NavIcon = ComponentType<{ size?: string | number; className?: string }>;

const ITEMS: Array<{ href: string; label: string; icon: NavIcon; permission: string; exact?: boolean }> = [
  { href: "/marketing/concorrentes", label: "Concorrentes", icon: Binoculars, permission: "marketing.concorrentes" },
  { href: "/marketing/calendario", label: "Calendário Editorial", icon: CalendarDays, permission: "marketing.calendario" },
  { href: "/marketing/gerador", label: "Gerador de Posts", icon: PanelsTopLeft, permission: "marketing.gerador" },
  { href: "/marketing/trafego", label: "Tráfego Pago", icon: MetaGlyph, permission: "marketing.trafego" },
  { href: "/marketing/inteligencia", label: "Inteligência Imobiliária", icon: MapPinned, permission: "marketing.inteligencia" },
  { href: "/marketing/integracoes", label: "Integrações", icon: Plug, permission: "marketing.integracoes" },
];

export function MarketingSubNav() {
  const pathname = usePathname();
  const canvasMode = useGlobalStore((state) => state.canvasMode);
  const { can, isLoading } = useMarketingAccess();
  if (canvasMode) return null;
  const items = isLoading ? [] : ITEMS.filter((item) => can(item.permission));
  return (
    <div className="border-b px-4 pt-3 sm:px-6 sm:pt-4" style={{ borderColor: "var(--border)" }}>
      <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        <nav className="flex min-w-max gap-1">
          {items.map((item) => {
            const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-11 items-center gap-1.5 px-3 pb-2 pt-1 text-sm font-medium transition-colors sm:min-h-0 sm:pb-3 sm:pt-0",
                  active ? "lc-aba-linha text-[var(--text-title)]" : "text-[var(--muted-foreground)] hover:text-[var(--text-title)]",
                )}
                style={{ borderBottom: "2px solid transparent" }}
              >
                {active && <motion.span layoutId="marketing-subnav" aria-hidden="true" className="lc-linha-luz" transition={{ type: "spring", stiffness: 420, damping: 36, mass: 0.9 }} />}
                <Icon size={15} />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
