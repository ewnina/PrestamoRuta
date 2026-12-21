export const TAMANOS = [10, 25, 50, 100, 0] as const;
export const TAMANO_DEFECTO = 10;

export interface Paginado<T> {
  items: T[];
  total: number;
  pagina: number;
  tamano: number;
  totalPaginas: number;
}

export function leerPaginacion(params: { pagina?: string; tamano?: string }) {
  const t = Number.parseInt(params.tamano ?? "", 10);
  const tamano = (TAMANOS as readonly number[]).includes(t) ? t : TAMANO_DEFECTO;
  const p = Number.parseInt(params.pagina ?? "", 10);
  const pagina = Number.isFinite(p) && p > 0 ? p : 1;
  return { pagina, tamano };
}

export function paginar<T>(todos: T[], pagina: number, tamano: number): Paginado<T> {
  const total = todos.length;
  if (tamano === 0) {
    return { items: todos, total, pagina: 1, tamano: 0, totalPaginas: 1 };
  }
  const totalPaginas = Math.max(1, Math.ceil(total / tamano));
  const actual = Math.min(pagina, totalPaginas);
  const inicio = (actual - 1) * tamano;
  return {
    items: todos.slice(inicio, inicio + tamano),
    total,
    pagina: actual,
    tamano,
    totalPaginas,
  };
}
