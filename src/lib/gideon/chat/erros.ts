/** Traduz o erro da API da IA para algo que a pessoa consegue resolver. */
export function mensagemDeErro(error: unknown): string {
  const status = typeof error === "object" && error !== null && "status" in error ? Number((error as { status?: number }).status) : 0;
  const texto = error instanceof Error ? error.message.toLowerCase() : "";
  if (/credit|crédito|saldo/.test(texto)) return "A conta da IA está sem créditos. Vincule o plano Max à organização do Console (claude.ai → Configurações → Cobrança → API credits) ou compre créditos no Console.";
  if (status === 401 || status === 403) return "A chave da IA foi recusada. Confira a ANTHROPIC_API_KEY no Coolify.";
  if (status === 429) return "A IA atingiu o limite de uso por agora. Tente de novo em alguns minutos.";
  if (status === 404) return "O modelo configurado para o Gideon não foi encontrado. Confira GIDEON_MODEL no Coolify.";
  return "O Gideon não conseguiu responder agora. Tente de novo em instantes.";
}
