/** Nome da marca: "Folha" em laranja e "tech" na cor do texto. */
export function Marca({ className }: { className?: string }) {
  return (
    <span className={className}>
      <span className="text-primary">Folha</span>tech Analytics
    </span>
  );
}
