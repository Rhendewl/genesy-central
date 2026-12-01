"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { GraduationCap, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { flattenAulas } from "@/lib/membros/progress";
import type { MembroCurso } from "@/lib/membros/types";
import { AdminModal, adminApi, Field, inputClass, StatusChip } from "./shared";

export function FormacoesGrid({ cursos, alunosPorCurso }: { cursos: MembroCurso[]; alunosPorCurso: Record<string, number> }) {
  const router = useRouter();
  const [novaAberta, setNovaAberta] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [criando, setCriando] = useState(false);

  async function criar() {
    if (!titulo.trim()) return;
    setCriando(true);
    try {
      const { item } = await adminApi<{ item: { id: string } }>("/cursos", "POST", { titulo, publicado: false });
      toast.success("Formação criada como rascunho");
      router.push(`/area-de-membros/formacoes/${item.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível criar");
      setCriando(false);
    }
  }

  return (
    <>
      <div className="mb-4 flex items-center gap-3">
        <p className="text-sm text-[var(--muted-foreground)]">
          {cursos.length ? `${cursos.length} ${cursos.length === 1 ? "formação" : "formações"}` : "Nenhuma formação ainda"}
        </p>
        <Button size="sm" className="ml-auto" icon={<Plus />} onClick={() => setNovaAberta(true)}>
          Nova formação
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {cursos.map((curso) => {
          const aulas = flattenAulas(curso).length;
          return (
            <Link key={curso.id} href={`/area-de-membros/formacoes/${curso.id}`} className="group block">
              <div
                className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--hover)] transition duration-300 group-hover:-translate-y-1 group-hover:border-white/25 group-hover:shadow-[0_24px_50px_rgba(0,0,0,0.45)]"
                style={{ aspectRatio: "2 / 3" }}
              >
                {curso.capa_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={curso.capa_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full flex-col justify-end bg-[linear-gradient(180deg,#14181b,#07090a)] p-4">
                    <GraduationCap size={20} className="mb-auto self-end text-white/25" />
                    <span className="text-base font-semibold uppercase leading-tight text-white/90">{curso.titulo}</span>
                  </div>
                )}
                <span className="absolute left-3 top-3">
                  <StatusChip publicado={curso.publicado} />
                </span>
              </div>
              <p className="mt-3 truncate text-sm font-semibold text-[var(--text-title)]">{curso.titulo}</p>
              <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                {curso.modulos.length} {curso.modulos.length === 1 ? "módulo" : "módulos"} · {aulas} {aulas === 1 ? "aula" : "aulas"} · {alunosPorCurso[curso.id] ?? 0} {(alunosPorCurso[curso.id] ?? 0) === 1 ? "aluno" : "alunos"}
              </p>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => setNovaAberta(true)}
          className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border)] text-sm text-[var(--muted-foreground)] transition hover:border-[var(--text-title)] hover:text-[var(--text-title)]"
          style={{ aspectRatio: "2 / 3" }}
        >
          <Plus size={22} />
          Nova formação
        </button>
      </div>

      <AdminModal
        open={novaAberta}
        onClose={() => setNovaAberta(false)}
        title="Nova formação"
        subtitle="Ela começa como rascunho; publique quando estiver pronta."
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setNovaAberta(false)}>Cancelar</Button>
            <Button size="sm" loading={criando} disabled={!titulo.trim()} onClick={() => void criar()}>Criar e configurar</Button>
          </>
        }
      >
        <Field label="Nome da formação">
          <input
            className={inputClass}
            value={titulo}
            onChange={(event) => setTitulo(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter") void criar(); }}
            placeholder="Ex.: Corretor de alta performance"
            autoFocus
          />
        </Field>
      </AdminModal>
    </>
  );
}
