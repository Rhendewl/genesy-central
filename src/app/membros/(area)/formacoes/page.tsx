import { getMembroSession, loadMembroCatalogo } from "@/lib/membros/server";
import { cursoProgress, flattenAulas, moduloProgress } from "@/lib/membros/progress";
import { MembrosFormacoesExplorer, type ExplorerCurso } from "@/components/membros/MembrosFormacoesExplorer";

export default async function MembrosFormacoesPage() {
  const session = (await getMembroSession())!;
  const { cursos, matriculados, concluidas, config } = await loadMembroCatalogo(session);

  const data: ExplorerCurso[] = cursos.map((curso) => {
    const progresso = cursoProgress(curso, concluidas);
    return {
      id: curso.id,
      titulo: curso.titulo,
      descricao: curso.descricao,
      locked: !matriculados.has(curso.id),
      rascunho: !curso.publicado,
      aulasTotal: progresso.total,
      aulasFeitas: progresso.feitas,
      modulos: curso.modulos.map((modulo) => {
        const p = moduloProgress(modulo, concluidas);
        return {
          id: modulo.id,
          titulo: modulo.titulo,
          capa_url: modulo.capa_url,
          capa_texto: modulo.capa_texto,
          capa_destaque: modulo.capa_destaque,
          pct: p.pct,
          total: p.total,
          rascunho: !modulo.publicado,
          aulas: modulo.aulas.map((aula) => ({ id: aula.id, titulo: aula.titulo, concluida: concluidas.has(aula.id) })),
        };
      }),
    };
  });

  const liberadas = data.filter((curso) => !curso.locked).length;
  const totalAulas = cursos.filter((curso) => matriculados.has(curso.id)).flatMap(flattenAulas).length;

  return (
    <div className="pt-10 sm:pt-14">
      <p className="mb-eyebrow flex items-center gap-3 !normal-case !tracking-normal !text-[13px] !font-medium">
        <span className="h-px w-5 bg-[linear-gradient(90deg,#b0c4d1,transparent)]" />
        <span className="text-white">{liberadas}</span> {liberadas === 1 ? "formação" : "formações"} no seu acesso · {totalAulas} aulas
      </p>
      <h1 className="mb-display mt-3 text-[3rem] leading-none text-white sm:text-[4rem]">Formações</h1>
      <MembrosFormacoesExplorer cursos={data} linkSuporte={config.link_suporte ?? config.link_comunidade} />
    </div>
  );
}
