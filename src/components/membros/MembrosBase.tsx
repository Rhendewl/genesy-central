"use client";

import { createContext, useContext } from "react";
import { membrosHref } from "@/lib/membros/host";

const MembrosBaseContext = createContext<string>("/membros");

export function MembrosBaseProvider({ base, children }: { base: string; children: React.ReactNode }) {
  return <MembrosBaseContext.Provider value={base}>{children}</MembrosBaseContext.Provider>;
}

/** Monta links da área de membros que funcionam no subdomínio e em /membros. */
export function useMembrosHref() {
  const base = useContext(MembrosBaseContext);
  return (path: string) => membrosHref(base, path);
}
