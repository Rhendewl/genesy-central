import { BadgeCheck, Bath, BedDouble, Building2, Car, Clock, Dumbbell, Gem, GraduationCap, MapPin, PawPrint, Ruler, ShieldCheck, Sparkles, Store, Sunrise, Trees, TrendingUp, UtensilsCrossed, Wallet, Waves, Baby, type LucideIcon } from "lucide-react";
import { LP_ICONE_PADRAO } from "@/lib/lp/types";

const ICONES: Record<string, LucideIcon> = {
  praia: Waves,
  vista: Sunrise,
  lazer: Building2,
  piscina: Bath,
  academia: Dumbbell,
  gourmet: UtensilsCrossed,
  natureza: Trees,
  seguranca: ShieldCheck,
  local: MapPin,
  vaga: Car,
  pet: PawPrint,
  kids: Baby,
  planta: Ruler,
  suite: BedDouble,
  acabamento: Gem,
  investimento: TrendingUp,
  financiamento: Wallet,
  prazo: Clock,
  comercio: Store,
  escola: GraduationCap,
  selo: BadgeCheck,
  estrela: Sparkles,
};

/** Ícone de traço fino de um diferencial. */
export function LpIcone({ nome, tamanho = 28 }: { nome: string; tamanho?: number }) {
  const Icone = ICONES[nome] ?? ICONES[LP_ICONE_PADRAO];
  return <Icone size={tamanho} strokeWidth={1.25} aria-hidden="true" />;
}
