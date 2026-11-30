import { notFound, redirect } from "next/navigation";
import { getMembroSession, getMembrosBase, loadMembroCatalogo } from "@/lib/membros/server";
import { membrosHref } from "@/lib/membros/host";
import { flattenAulas, proximaAula } from "@/lib/membros/progress";

/** Abre a formação na próxima aula a assistir. */
export default async function MembrosCursoPage({ params }: { params: { id: string } }) {
  const session = (await getMembroSession())!;
  const base = getMembrosBase();
  const { cursos, matriculados, concluidas } = await loadMembroCatalogo(session);
  const curso = cursos.find((item) => item.id === params.id);
  if (!curso) notFound();
  if (!matriculados.has(curso.id)) redirect(membrosHref(base, "/formacoes"));
  const aula = proximaAula(flattenAulas(curso), concluidas);
  redirect(membrosHref(base, aula ? `/aula/${aula.id}` : `/formacoes#${curso.id}`));
}
