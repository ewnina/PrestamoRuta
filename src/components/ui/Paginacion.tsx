import Link from "next/link";
import { TAMANOS } from "@/lib/paginacion";

interface PaginacionProps {
  ruta: string;
  pagina: number;
  totalPaginas: number;
  tamano: number;
  total: number;
  filtros?: Record<string, string | undefined>;
}

function href(ruta: string, filtros: Record<string, string | undefined>, extra: Record<string, string>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...filtros, ...extra })) if (v) params.set(k, v);
  const qs = params.toString();
  return qs ? `${ruta}?${qs}` : ruta;
}

export function Paginacion({ ruta, pagina, totalPaginas, tamano, total, filtros = {} }: PaginacionProps) {
  const enlace = "rounded border border-gray-300 px-2 py-1 text-sm hover:bg-gray-100";
  const activo = "rounded border border-primary bg-primary px-2 py-1 text-sm text-white";
  const base = { ...filtros };

  return (
    <nav aria-label="Paginación" className="no-print mt-3 flex flex-wrap items-center justify-between gap-3 text-sm">
      <div className="flex items-center gap-1">
        <span className="mr-1">Mostrar:</span>
        {TAMANOS.map((t) => (
          <Link
            key={t}
            href={href(ruta, base, { tamano: String(t), pagina: "1" })}
            aria-current={t === tamano ? "true" : undefined}
            className={t === tamano ? activo : enlace}
          >
            {t === 0 ? "Todos" : t}
          </Link>
        ))}
        <span className="ml-2 text-gray-600">{total} registro(s)</span>
      </div>
      {tamano !== 0 && totalPaginas > 1 && (
        <div className="flex items-center gap-1">
          {pagina > 1 && (
            <Link
              href={href(ruta, base, { tamano: String(tamano), pagina: String(pagina - 1) })}
              className={enlace}
            >
              Anterior
            </Link>
          )}
          <span className="px-2">
            Página {pagina} de {totalPaginas}
          </span>
          {pagina < totalPaginas && (
            <Link
              href={href(ruta, base, { tamano: String(tamano), pagina: String(pagina + 1) })}
              className={enlace}
            >
              Siguiente
            </Link>
          )}
        </div>
      )}
    </nav>
  );
}
