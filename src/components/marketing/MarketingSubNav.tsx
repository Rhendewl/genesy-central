"use client";

import { motion } from "framer-motion";
import type { ComponentType, SVGProps } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Binoculars, CalendarDays, MapPinned, PanelsTopLeft } from "lucide-react";
import { InstagramGlyph } from "@/components/marketing/InstagramReports";
import { cn } from "@/lib/utils";
import { useGlobalStore } from "@/store";
import { useMarketingAccess } from "@/hooks/useMarketingAccess";

function MetaGlyph({ size = 16, ...props }: SVGProps<SVGSVGElement> & { size?: string | number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 21" fill="none" aria-hidden="true" {...props}>
      <path
        d="M2.1 16.8C3.8 10.1 7.3 2.2 11.5 2.2c3.1 0 5.3 3.7 7.5 7.3 2 3.3 4 6.6 6.5 6.6 2.1 0 3.7-2.4 4.4-4.7M29.9 4.2c-1.1-1.3-2.4-2-4-2-4.5 0-7.8 7.6-10 12-1.5 3-2.8 5.1-4.7 5.1-2.7 0-4.4-3.5-6.1-6.8"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type NavIcon = ComponentType<{ size?: string | number; className?: string }>;

const ITEMS: Array<{ href: string; label: string; icon: NavIcon; permission: string; exact?: boolean }> = [
  { href: "/marketing/relatorios", label: "Central do Instagram", icon: InstagramGlyph, permission: "marketing.instagram" },
  { href: "/marketing/concorrentes", label: "Concorrentes", icon: Binoculars, permission: "marketing.concorrentes" },
  { href: "/marketing/calendario", label: "Calendário Editorial", icon: CalendarDays, permission: "marketing.calendario" },
  { href: "/marketing/gerador", label: "Gerador de Posts", icon: PanelsTopLeft, permission: "marketing.gerador" },
  { href: "/marketing/trafego", label: "Tráfego Pago", icon: MetaGlyph, permission: "marketing.trafego" },
  { href: "/marketing/inteligencia", label: "Inteligência Imobiliária", icon: MapPinned, permission: "marketing.inteligencia" },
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
