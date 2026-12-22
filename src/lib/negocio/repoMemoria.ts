import type { CuotaDB, PagoDB, PrestamoDB, Repositorio } from "./servicio";

/** Repositorio en memoria para pruebas del servicio y de la sincronización offline. */
export function repoEnMemoria(clientes: string[] = ["c1"]) {
  let seq = 0;
  let numero = 0;
  const prestamos = new Map<string, PrestamoDB & { idOperacion?: string }>();
  const cuotas = new Map<string, CuotaDB & { prestamoId: string }>();
  const pagos = new Map<string, PagoDB>();
  const id = () => `id${++seq}`;

  const repo: Repositorio = {
    clienteExiste: async (c) => clientes.includes(c),
    obtenerPrestamo: async (i) => prestamos.get(i) ?? null,
    buscarPrestamoPorOperacion: async (op) => [...prestamos.values()].find((p) => p.idOperacion === op) ?? null,
    crearPrestamo: async (d) => {
      const p = { ...d, id: id() };
      prestamos.set(p.id, p);
      return p;
    },
    eliminarPrestamo: async (i) => void prestamos.delete(i),
    siguienteNumeroPrestamo: async () => ++numero,
    listarCuotas: async (pid) =>
      [...cuotas.values()].filter((c) => c.prestamoId === pid).map((c) => ({ ...c })),
    crearCuotas: async (pid, nuevas) => {
      for (const c of nuevas) {
        const i = id();
        cuotas.set(i, { ...c, id: i, prestamoId: pid });
      }
    },
    actualizarCuota: async (i, pagado) => void (cuotas.get(i)!.pagado = pagado),
    eliminarCuota: async (i) => void cuotas.delete(i),
    listarPagos: async (pid) => [...pagos.values()].filter((p) => p.prestamoId === pid).map((p) => ({ ...p })),
    obtenerPago: async (i) => pagos.get(i) ?? null,
    buscarPagoPorOperacion: async (op) => [...pagos.values()].find((p) => p.idOperacion === op) ?? null,
    crearPago: async (d) => {
      const p = { ...d, id: id() };
      pagos.set(p.id, p);
      return p;
    },
    actualizarPago: async (i, r) => void Object.assign(pagos.get(i)!, r),
    eliminarPago: async (i) => void pagos.delete(i),
  };
  return { repo, prestamos, cuotas, pagos };
}
