import "server-only";
import { clienteDatos } from "@/lib/amplify-data";
import { resumir } from "@/lib/negocio/resumir";
import type { CuotaNegocio, PrestamoNegocio, ResumenPrestamo } from "@/lib/negocio/tipos";
import { normalizarTexto } from "@/lib/clientes/validacion";

export interface PrestamoCartera {
  id: string;
  numero: number | null;
  clienteId: string;
  clienteNombre: string;
  prestamo: PrestamoNegocio;
  cuotas: CuotaNegocio[];
  pagos: PagoCartera[];
  resumen: ResumenPrestamo;
}

export interface PagoCartera {
  id: string;
  fecha: string;
  monto: number;
  montoInteres: number;
  montoCapital: number;
  saldoCapitalDespues: number;
  interesPendienteDespues: number;
  nota: string | null;
}

async function recolectar<T>(
  pagina: (token?: string | null) => Promise<{ data: T[]; nextToken?: string | null; errors?: readonly unknown[] }>,
): Promise<T[]> {
  const todos: T[] = [];
  let token: string | null | undefined;
  do {
    const r = await pagina(token);
    if (r.errors?.length) throw new Error("No se pudo consultar la información de préstamos.");
    todos.push(...r.data);
    token = r.nextToken;
  } while (token);
  return todos;
}

/**
 * Carga la cartera completa y calcula cada resumen con `resumir` (única fuente de saldos).
 * Los listados paginan en memoria sobre este resultado.
 */
export async function cargarCartera(): Promise<PrestamoCartera[]> {
  const c = clienteDatos();
  const [prestamos, clientes, cuotas, pagos] = await Promise.all([
    recolectar((nextToken) =>
      c.models.Prestamo.list({
        selectionSet: ["id", "numero", "clienteId", "fecha", "monto", "interes", "cuota"],
        nextToken,
      }),
    ),
    recolectar((nextToken) => c.models.Cliente.list({ selectionSet: ["id", "nombre"], nextToken })),
    recolectar((nextToken) =>
      c.models.Cuota.list({
        selectionSet: ["prestamoId", "numero", "fechaVencimiento", "monto", "pagado"],
        nextToken,
      }),
    ),
    recolectar((nextToken) =>
      c.models.Pago.list({
        selectionSet: [
          "id", "prestamoId", "fecha", "monto", "montoInteres", "montoCapital",
          "saldoCapitalDespues", "interesPendienteDespues", "nota",
        ],
        nextToken,
      }),
    ),
  ]);

  const nombres = new Map(clientes.map((x) => [x.id, x.nombre]));
  const cuotasPor = new Map<string, CuotaNegocio[]>();
  for (const q of cuotas) {
    const lista = cuotasPor.get(q.prestamoId) ?? [];
    lista.push({ numero: q.numero, fechaVencimiento: q.fechaVencimiento, monto: q.monto, pagado: q.pagado });
    cuotasPor.set(q.prestamoId, lista);
  }
  const pagosPor = new Map<string, PagoCartera[]>();
  for (const p of pagos) {
    const lista = pagosPor.get(p.prestamoId) ?? [];
    lista.push({ ...p, nota: p.nota ?? null });
    pagosPor.set(p.prestamoId, lista);
  }

  return prestamos.map((p) => {
    const negocio: PrestamoNegocio = { fecha: p.fecha, monto: p.monto, interes: p.interes, cuota: p.cuota };
    const cs = (cuotasPor.get(p.id) ?? []).sort((a, b) => a.numero - b.numero);
    const ps = (pagosPor.get(p.id) ?? []).sort((a, b) => a.fecha.localeCompare(b.fecha));
    return {
      id: p.id,
      numero: p.numero ?? null,
      clienteId: p.clienteId,
      clienteNombre: nombres.get(p.clienteId) ?? "(cliente eliminado)",
      prestamo: negocio,
      cuotas: cs,
      pagos: ps,
      resumen: resumir(negocio, cs, ps),
    };
  });
}

export async function cargarPrestamo(id: string): Promise<PrestamoCartera | null> {
  const c = clienteDatos();
  const { data: p, errors } = await c.models.Prestamo.get({ id });
  if (errors?.length) throw new Error("No se pudo consultar el préstamo.");
  if (!p) return null;
  const [cuotas, pagos, cliente] = await Promise.all([
    recolectar((nextToken) => p.cuotas({ nextToken })),
    recolectar((nextToken) => p.pagos({ nextToken })),
    c.models.Cliente.get({ id: p.clienteId }, { selectionSet: ["nombre"] }),
  ]);
  const negocio: PrestamoNegocio = { fecha: p.fecha, monto: p.monto, interes: p.interes, cuota: p.cuota };
  const cs: CuotaNegocio[] = cuotas
    .map((q) => ({ numero: q.numero, fechaVencimiento: q.fechaVencimiento, monto: q.monto, pagado: q.pagado }))
    .sort((a, b) => a.numero - b.numero);
  const ps: PagoCartera[] = pagos
    .map((x) => ({
      id: x.id, fecha: x.fecha, monto: x.monto, montoInteres: x.montoInteres, montoCapital: x.montoCapital,
      saldoCapitalDespues: x.saldoCapitalDespues, interesPendienteDespues: x.interesPendienteDespues,
      nota: x.nota ?? null,
    }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  return {
    id: p.id,
    numero: p.numero ?? null,
    clienteId: p.clienteId,
    clienteNombre: cliente.data?.nombre ?? "(cliente eliminado)",
    prestamo: negocio,
    cuotas: cs,
    pagos: ps,
    resumen: resumir(negocio, cs, ps),
  };
}

export function coincideBusqueda(f: PrestamoCartera, q: string): boolean {
  const n = normalizarTexto(q);
  if (!n) return true;
  return normalizarTexto(f.clienteNombre).includes(n) || String(f.numero ?? "") === n;
}
