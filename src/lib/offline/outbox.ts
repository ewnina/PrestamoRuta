import type { Reparto } from "@/lib/negocio/tipos";
import type { OperacionOutbox } from "./tipos";

/** Tras tantos fallos NO de red el operación pasa a «error» y espera un reintento manual. */
export const MAX_REINTENTOS = 8;

/** Espera creciente entre reintentos: 2 s, 4 s, 8 s… hasta 5 min. */
export function esperaBackoff(reintentos: number): number {
  return Math.min(5 * 60_000, 2000 * 2 ** reintentos);
}

export function nuevaOperacionPago(
  datos: { prestamoId: string; fecha: string; monto: number; nota: string | null; reparto: Reparto },
  idOperacion: string = crypto.randomUUID(),
  ahora: Date = new Date(),
): OperacionOutbox {
  return {
    idOperacion,
    tipo: "registrarPago",
    payload: datos,
    creadaEn: ahora.toISOString(),
    estado: "pendiente",
    reintentos: 0,
    proximoIntento: 0,
  };
}

export function nuevaOperacionCuotas(
  prestamoId: string,
  idOperacion: string = crypto.randomUUID(),
  ahora: Date = new Date(),
): OperacionOutbox {
  return {
    idOperacion,
    tipo: "actualizarCuotas",
    payload: { prestamoId },
    creadaEn: ahora.toISOString(),
    estado: "pendiente",
    reintentos: 0,
    proximoIntento: 0,
  };
}

/**
 * Siguiente operación lista de cada préstamo. El orden es FIFO por préstamo: si la primera
 * operación está en conflicto o en error, las posteriores del mismo préstamo esperan, porque
 * dependen de su resultado (el servidor revalida todo el historial al aplicar cada pago).
 */
export function seleccionarEnvio(ops: OperacionOutbox[], ahora: number): OperacionOutbox[] {
  const porPrestamo = new Map<string, OperacionOutbox[]>();
  for (const op of [...ops].sort((a, b) => a.creadaEn.localeCompare(b.creadaEn))) {
    const lista = porPrestamo.get(op.payload.prestamoId) ?? [];
    lista.push(op);
    porPrestamo.set(op.payload.prestamoId, lista);
  }
  const listas: OperacionOutbox[] = [];
  for (const lista of porPrestamo.values()) {
    const cabeza = lista[0];
    if (cabeza.estado === "pendiente" && cabeza.proximoIntento <= ahora) listas.push(cabeza);
  }
  return listas;
}

export function contarPendientes(ops: OperacionOutbox[]): number {
  return ops.length;
}
