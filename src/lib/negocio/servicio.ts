import { aplicarPagos } from "./aplicarPagos";
import { calcularCuota } from "./dinero";
import { generarCuotas } from "./generarCuotas";
import {
  PagoInvalidoError,
  type CuotaNegocio,
  type FechaISO,
  type PagoEntrada,
  type PrestamoNegocio,
  type Reparto,
} from "./tipos";

export interface PrestamoDB extends PrestamoNegocio {
  id: string;
  clienteId: string;
  numero?: number | null;
}
export interface CuotaDB extends CuotaNegocio {
  id: string;
}
export interface PagoDB extends PagoEntrada, Reparto {
  id: string;
  prestamoId: string;
  nota?: string | null;
  idOperacion: string;
}

/** Acceso a datos. La implementación real (DynamoDB vía Amplify) vive en la Lambda. */
export interface Repositorio {
  clienteExiste(id: string): Promise<boolean>;
  obtenerPrestamo(id: string): Promise<PrestamoDB | null>;
  buscarPrestamoPorOperacion(idOperacion: string): Promise<PrestamoDB | null>;
  crearPrestamo(datos: Omit<PrestamoDB, "id"> & { idOperacion: string; creadoPor?: string }): Promise<PrestamoDB>;
  eliminarPrestamo(id: string): Promise<void>;
  siguienteNumeroPrestamo(): Promise<number>;
  listarCuotas(prestamoId: string): Promise<CuotaDB[]>;
  crearCuotas(prestamoId: string, cuotas: CuotaNegocio[]): Promise<void>;
  actualizarCuota(id: string, pagado: number): Promise<void>;
  eliminarCuota(id: string): Promise<void>;
  listarPagos(prestamoId: string): Promise<PagoDB[]>;
  obtenerPago(id: string): Promise<PagoDB | null>;
  buscarPagoPorOperacion(idOperacion: string): Promise<PagoDB | null>;
  crearPago(datos: Omit<PagoDB, "id"> & { creadoPor?: string }): Promise<PagoDB>;
  actualizarPago(id: string, reparto: Reparto): Promise<void>;
  eliminarPago(id: string): Promise<void>;
}

const MONTO_MAXIMO = 99_999_999_900; // RD$999,999,999.00 en centavos
const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function aNegocio(p: PrestamoDB): PrestamoNegocio {
  return { fecha: p.fecha, monto: p.monto, interes: p.interes, cuota: p.cuota };
}

async function cargarPrestamo(repo: Repositorio, id: string): Promise<PrestamoDB> {
  const p = await repo.obtenerPrestamo(id);
  if (!p) throw new Error("El préstamo no existe.");
  return p;
}

/**
 * Recalcula desde cero `pagado` de cuotas y los campos *Despues de pagos, y persiste solo
 * las diferencias. Es convergente: repetirla tras un fallo parcial deja el estado correcto.
 */
export async function sincronizarEstado(repo: Repositorio, prestamoId: string) {
  const prestamo = await cargarPrestamo(repo, prestamoId);
  const [cuotas, pagos] = await Promise.all([repo.listarCuotas(prestamoId), repo.listarPagos(prestamoId)]);
  const res = aplicarPagos(aNegocio(prestamo), cuotas, pagos);

  const actualesCuotas = new Map(cuotas.map((c) => [c.numero, c]));
  for (const c of res.cuotas) {
    const actual = actualesCuotas.get(c.numero)!;
    if (actual.pagado !== c.pagado) await repo.actualizarCuota(actual.id, c.pagado);
  }
  const actualesPagos = new Map(pagos.map((p) => [p.id, p]));
  for (const p of res.pagos) {
    const a = actualesPagos.get(p.id)!;
    if (
      a.montoInteres !== p.montoInteres ||
      a.montoCapital !== p.montoCapital ||
      a.saldoCapitalDespues !== p.saldoCapitalDespues ||
      a.interesPendienteDespues !== p.interesPendienteDespues
    ) {
      await repo.actualizarPago(p.id, {
        montoInteres: p.montoInteres,
        montoCapital: p.montoCapital,
        saldoCapitalDespues: p.saldoCapitalDespues,
        interesPendienteDespues: p.interesPendienteDespues,
      });
    }
  }
  return res;
}

/** Genera las cuotas faltantes hasta `hasta`. Idempotente. Devuelve cuántas creó. */
export async function actualizarCuotas(repo: Repositorio, prestamoId: string, hasta: FechaISO) {
  const prestamo = await cargarPrestamo(repo, prestamoId);
  const [existentes, pagos] = await Promise.all([repo.listarCuotas(prestamoId), repo.listarPagos(prestamoId)]);
  const nuevas = generarCuotas(aNegocio(prestamo), existentes, pagos, hasta);
  if (nuevas.length > 0) {
    await repo.crearCuotas(prestamoId, nuevas);
    await sincronizarEstado(repo, prestamoId);
  }
  return { creadas: nuevas.length };
}

export interface EntradaPago {
  prestamoId: string;
  fecha: FechaISO;
  monto: number;
  nota?: string | null;
  idOperacion: string;
  creadoPor?: string;
}

const NUEVO = "__nuevo__";

export async function registrarPagoServicio(repo: Repositorio, e: EntradaPago, hoy: FechaISO) {
  const previo = await repo.buscarPagoPorOperacion(e.idOperacion);
  if (previo) {
    await sincronizarEstado(repo, previo.prestamoId);
    return { pagoId: previo.id, idempotente: true };
  }

  if (!FECHA_REGEX.test(e.fecha)) throw new PagoInvalidoError("La fecha del pago no es válida.");
  if (!Number.isInteger(e.monto) || e.monto <= 0) {
    throw new PagoInvalidoError("El monto del pago debe ser mayor que cero.");
  }
  if ((e.nota ?? "").length > 200) throw new PagoInvalidoError("La nota no puede exceder 200 caracteres.");
  if (!e.idOperacion) throw new PagoInvalidoError("Falta el identificador de la operación.");

  await actualizarCuotas(repo, e.prestamoId, e.fecha > hoy ? e.fecha : hoy);

  const prestamo = await cargarPrestamo(repo, e.prestamoId);
  const [cuotas, pagos] = await Promise.all([repo.listarCuotas(e.prestamoId), repo.listarPagos(e.prestamoId)]);
  const { pagos: aplicados } = aplicarPagos(aNegocio(prestamo), cuotas, [
    ...pagos,
    { id: NUEVO, fecha: e.fecha, monto: e.monto },
  ]);
  const nuevo = aplicados.find((p) => p.id === NUEVO)!;

  const creado = await repo.crearPago({
    prestamoId: e.prestamoId,
    fecha: e.fecha,
    monto: e.monto,
    montoInteres: nuevo.montoInteres,
    montoCapital: nuevo.montoCapital,
    saldoCapitalDespues: nuevo.saldoCapitalDespues,
    interesPendienteDespues: nuevo.interesPendienteDespues,
    nota: e.nota?.trim() || null,
    idOperacion: e.idOperacion,
    creadoPor: e.creadoPor,
  });
  await sincronizarEstado(repo, e.prestamoId);
  return { pagoId: creado.id, idempotente: false };
}

export async function eliminarPagoServicio(repo: Repositorio, pagoId: string) {
  const pago = await repo.obtenerPago(pagoId);
  if (!pago) return { eliminado: false };
  await repo.eliminarPago(pagoId);
  await sincronizarEstado(repo, pago.prestamoId);
  return { eliminado: true };
}

export interface EntradaPrestamo {
  clienteId: string;
  fecha: FechaISO;
  monto: number;
  interes: number;
  idOperacion: string;
  creadoPor?: string;
}

export async function crearPrestamoServicio(repo: Repositorio, e: EntradaPrestamo) {
  const previo = await repo.buscarPrestamoPorOperacion(e.idOperacion);
  if (previo) return { prestamoId: previo.id, numero: previo.numero ?? null, idempotente: true };

  if (!FECHA_REGEX.test(e.fecha)) throw new Error("La fecha del préstamo no es válida.");
  if (!Number.isInteger(e.monto) || e.monto <= 0 || e.monto > MONTO_MAXIMO) {
    throw new Error("El monto debe ser mayor que 0 y no exceder 999,999,999.");
  }
  if (!(e.interes >= 0 && e.interes <= 100) || Math.round(e.interes * 100) / 100 !== e.interes) {
    throw new Error("El interés debe estar entre 0 y 100 (máximo 2 decimales).");
  }
  if (!(await repo.clienteExiste(e.clienteId))) throw new Error("El cliente no existe.");

  const numero = await repo.siguienteNumeroPrestamo();
  const creado = await repo.crearPrestamo({
    clienteId: e.clienteId,
    fecha: e.fecha,
    monto: e.monto,
    interes: e.interes,
    cuota: calcularCuota(e.monto, e.interes),
    numero,
    idOperacion: e.idOperacion,
    creadoPor: e.creadoPor,
  });
  return { prestamoId: creado.id, numero, idempotente: false };
}

export async function eliminarPrestamoServicio(repo: Repositorio, prestamoId: string) {
  const pagos = await repo.listarPagos(prestamoId);
  if (pagos.length > 0) throw new Error("No se puede eliminar un préstamo que tiene pagos.");
  for (const c of await repo.listarCuotas(prestamoId)) await repo.eliminarCuota(c.id);
  await repo.eliminarPrestamo(prestamoId);
  return { eliminado: true };
}
