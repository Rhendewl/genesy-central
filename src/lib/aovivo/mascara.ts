/** (85) 99999-9999 enquanto digita; aceita colar com +55 e corta no 11º número. */
export function mascaraTelefone(valor: string): string {
  let d = valor.replace(/\D/g, "");
  if (d.length > 11 && d.startsWith("55")) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const resto = d.slice(2);
  const meio = resto.length > 8 ? 5 : 4;
  if (resto.length <= meio) return `(${ddd}) ${resto}`;
  return `(${ddd}) ${resto.slice(0, meio)}-${resto.slice(meio)}`;
}
