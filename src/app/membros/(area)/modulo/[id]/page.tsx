import { notFound, redirect } from "next/navigation";
import { getMembroSession, getMembrosBase, loadMembroCatalogo } from "@/lib/membros/server";
import { membrosHref } from "@/lib/membros/host";
import { proximaAula } from "@/lib/membros/progress";

/** Abre o módulo na próxima aula a assistir. */
export default async function MembrosModuloPage({ params }: { params: { id: string } }) {
  const session = (await getMembroSession())!;
  const base = getMembrosBase();
  const { cursos, matriculados, concluidas } = await loadMembroCatalogo(session);
  const curso = cursos.find((item) => item.modulos.some((modulo) => modulo.id === params.id));
  const modulo = curso?.modulos.find((item) => item.id === params.id);
  if (!curso || !modulo) notFound();
  if (!matriculados.has(curso.id)) redirect(membrosHref(base, "/formacoes"));
  const aula = proximaAula(modulo.aulas, concluidas);
  redirect(membrosHref(base, aula ? `/aula/${aula.id}` : `/formacoes#${curso.id}`));
}
