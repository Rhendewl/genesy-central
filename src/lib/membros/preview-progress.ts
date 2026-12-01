// Progresso do administrador no modo visualização: fica só num cookie do
// navegador dele (não vai para o banco nem aparece nos relatórios), para que
// ele consiga testar a experiência completa do aluno.

export const PREVIEW_PROGRESS_COOKIE = "mb_preview_progresso";
const MAX_ITENS = 90;

export interface PreviewProgress {
  /** aula_id -> data de conclusão (ISO) */
  [aulaId: string]: string;
}

export function parsePreviewProgress(raw: string | undefined | null): PreviewProgress {
  if (!raw) return {};
  const result: PreviewProgress = {};
  for (const item of raw.split(".")) {
    const [id, ts] = item.split("~");
    if (!/^[0-9a-f-]{36}$/i.test(id ?? "")) continue;
    const seconds = Number.parseInt(ts ?? "", 36);
    result[id] = new Date(Number.isFinite(seconds) ? seconds * 1000 : Date.now()).toISOString();
  }
  return result;
}

export function serializePreviewProgress(progress: PreviewProgress): string {
  return Object.entries(progress)
    .sort((a, b) => b[1].localeCompare(a[1]))
    .slice(0, MAX_ITENS)
    .map(([id, iso]) => `${id}~${Math.floor(new Date(iso).getTime() / 1000).toString(36)}`)
    .join(".");
}
