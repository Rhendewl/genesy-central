/**
 * Painel de vidro que abraça um módulo inteiro e desfoca o papel de parede atrás dele. Todo módulo do
 * dock, menos o Início, mora num painel: módulo novo ganha um layout.tsx com este componente.
 */
export function PainelDoModulo({ children }: { children: React.ReactNode }) {
  return (
    <div className="painel-modulo">
      <div aria-hidden className="modulo-vidro" />
      {children}
    </div>
  );
}
