import Link from "next/link";

interface Miga {
  etiqueta: string;
  href?: string;
}

interface ContentHeaderProps {
  titulo: string;
  migas?: Miga[];
}

export function ContentHeader({ titulo, migas = [] }: ContentHeaderProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <h1 className="text-2xl font-medium">{titulo}</h1>
      <nav aria-label="Ruta de navegación" className="no-print text-sm text-gray-600">
        <ol className="flex gap-1">
          <li>
            <Link href="/dashboard" className="text-primary hover:underline">
              Inicio
            </Link>
          </li>
          {migas.map((m) => (
            <li key={m.etiqueta} className="flex gap-1">
              <span aria-hidden>/</span>
              {m.href ? (
                <Link href={m.href} className="text-primary hover:underline">
                  {m.etiqueta}
                </Link>
              ) : (
                <span aria-current="page">{m.etiqueta}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}
