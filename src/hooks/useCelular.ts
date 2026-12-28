"use client";

import { useEffect, useState } from "react";

/** true abaixo de 768 px, onde a navegação é o dock do celular. null antes de medir. */
export function useCelular(): boolean | null {
  const [celular, setCelular] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const ler = () => setCelular(mq.matches);
    ler();
    mq.addEventListener("change", ler);
    return () => mq.removeEventListener("change", ler);
  }, []);
  return celular;
}
