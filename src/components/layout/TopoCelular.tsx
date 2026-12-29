"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { tituloDaTela } from "@/lib/navigation/areas";
import "./topo-celular.css";

/** Barra dos módulos no celular: G da Genesy (volta ao Início) e o nome do módulo. O Início tem a própria. */
export function TopoCelular() {
  const titulo = tituloDaTela(usePathname() ?? "/");
  if (!titulo) return null;
  return (
    <div className="topo-celular md:hidden">
      <Link href="/" aria-label="Ir para o Início" className="-ml-2 flex h-11 w-11 flex-none items-center justify-center rounded-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/g-cinza.svg" alt="" width={26} height={26} draggable={false} className="h-[26px] w-auto" />
      </Link>
      {/* Lugar para o módulo pôr algo ao lado do nome (ex.: a cápsula de tempo da Prancheta). */}
      <span id="topo-celular-slot" className="ml-auto flex min-w-0 items-center" />
      <p className="min-w-0 truncate text-[13.5px] font-normal uppercase tracking-[0.2em]" style={{ color: "var(--text-title)" }}>{titulo}</p>
    </div>
  );
}
