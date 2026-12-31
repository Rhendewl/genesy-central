"use client";

import { useMemo } from "react";
import { Globe2 } from "lucide-react";
import { SearchPicker } from "@/components/ui/SearchPicker";
import { listaDeFusos } from "@/lib/appointments/fusos";

/** Escolha do fuso da agenda: Brasil primeiro, depois qualquer fuso do mundo, com busca. */
export function FusoPicker({ value, onChange, disabled }: { value: string; onChange: (tz: string) => void; disabled?: boolean }) {
  const items = useMemo(() => listaDeFusos(value), [value]);
  return (
    <SearchPicker
      aria-label="Fuso horário"
      items={items.map((f) => ({ ...f, icon: <Globe2 size={15} /> }))}
      value={value}
      onChange={(v) => v && onChange(v)}
      searchPlaceholder="Buscar cidade, país ou UTC…"
      emptyText="Nenhum fuso com esse nome"
      searchThreshold={0}
      disabled={disabled}
    />
  );
}
