"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import type { MembroConfig, MembroCurso } from "@/lib/membros/types";
import { adminApi } from "./shared";

export interface ConteudoAdmin {
  cursos: MembroCurso[];
  totalAlunos: number;
  alunosPorCurso: Record<string, number>;
  config: MembroConfig;
}

/** Carrega a árvore completa da área de membros para o painel admin. */
export function useConteudoAdmin() {
  const [dados, setDados] = useState<ConteudoAdmin | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      setDados(await adminApi<ConteudoAdmin>("/conteudo"));
      setErro(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível carregar";
      setErro(message);
      toast.error(message);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return { dados, erro, carregar };
}
