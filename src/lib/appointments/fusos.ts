// Lista de fusos horários para as agendas: os do Brasil primeiro, depois todos os do mundo.

export type Fuso = { id: string; label: string; description: string; badge: string; group: string };

const BRASIL: Array<[string, string]> = [
  ["America/Sao_Paulo", "Brasília"], ["America/Fortaleza", "Fortaleza"], ["America/Recife", "Recife"],
  ["America/Maceio", "Maceió"], ["America/Bahia", "Salvador"], ["America/Belem", "Belém"],
  ["America/Manaus", "Manaus"], ["America/Cuiaba", "Cuiabá"], ["America/Porto_Velho", "Porto Velho"],
  ["America/Boa_Vista", "Boa Vista"], ["America/Rio_Branco", "Rio Branco"], ["America/Noronha", "Fernando de Noronha"],
];

/** Diferença para o UTC agora, em minutos, e o texto "UTC−3" / "UTC+5:30". */
export function deslocamento(tz: string, quando = new Date()): { minutos: number; texto: string } {
  try {
    const parte = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "shortOffset" }).formatToParts(quando).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
    const m = parte.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/);
    if (!m) return { minutos: 0, texto: "UTC" };
    const minutos = (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
    return { minutos, texto: `UTC${m[1] === "-" ? "−" : "+"}${Number(m[2])}${m[3] && m[3] !== "00" ? `:${m[3]}` : ""}` };
  } catch { return { minutos: 0, texto: "UTC" }; }
}

function nomeLongo(tz: string): string {
  try { return new Intl.DateTimeFormat("pt-BR", { timeZone: tz, timeZoneName: "longGeneric" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value ?? ""; }
  catch { return ""; }
}

const cidade = (tz: string) => (tz.split("/").pop() ?? tz).replace(/_/g, " ");

function todos(): string[] {
  const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
  try { const lista = intl.supportedValuesOf?.("timeZone"); if (lista?.length) return lista.includes("UTC") ? lista : [...lista, "UTC"]; } catch { /* navegador antigo */ }
  return [...BRASIL.map(([id]) => id), "UTC"];
}

let cache: Fuso[] | null = null;

/** Todos os fusos, com o atual garantido na lista mesmo que o navegador não o conheça. */
export function listaDeFusos(atual?: string): Fuso[] {
  if (!cache) {
    const brasil = new Set(BRASIL.map(([id]) => id));
    const item = (id: string, label: string, group: string): Fuso => {
      const d = deslocamento(id), longo = nomeLongo(id);
      return { id, label, description: [id === "UTC" ? "Tempo universal coordenado" : longo, id].filter(Boolean).join(" · "), badge: d.texto, group };
    };
    const mundo = todos().filter((id) => !brasil.has(id))
      .map((id) => ({ id, d: deslocamento(id).minutos }))
      .sort((a, b) => a.d - b.d || cidade(a.id).localeCompare(cidade(b.id), "pt-BR"))
      .map(({ id }) => item(id, id === "UTC" ? "UTC" : `${cidade(id)}${id.includes("/") ? ` (${id.split("/")[0].replace(/_/g, " ")})` : ""}`, "Todos os fusos"));
    cache = [...BRASIL.map(([id, nome]) => item(id, nome, "Brasil")), ...mundo];
  }
  if (atual && !cache.some((f) => f.id === atual)) return [{ id: atual, label: cidade(atual), description: atual, badge: deslocamento(atual).texto, group: "Brasil" }, ...cache];
  return cache;
}

/** Nome curto para mostrar o fuso escolhido. */
export function nomeDoFuso(tz: string): string {
  const f = listaDeFusos(tz).find((x) => x.id === tz);
  return f ? `${f.label} (${f.badge})` : tz;
}
