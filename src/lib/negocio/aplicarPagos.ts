import {
  PagoInvalidoError,
  type CuotaNegocio,
  type PagoAplicado,
  type PagoEntrada,
  type PrestamoNegocio,
} from "./tipos";

function pendiente(c: CuotaNegocio): number {
  return c.monto - c.pagado;
}

/**
 * Reproduce TODOS los pagos desde cero, en orden cronológico (misma fecha: orden de entrada).
 * - Un pago solo alcanza cuotas ya generadas a su fecha (fechaVencimiento <= fecha del pago).
 * - Reparto: primero interés pendiente (cuota más antigua primero), el resto a capital.
 * - Se rechaza un pago que excede interés pendiente + saldo de capital.
 * Recalcula `pagado` de cada cuota y los campos `*Despues` de cada pago.
 */
export function aplicarPagos<P extends PagoEntrada>(
  prestamo: PrestamoNegocio,
  cuotas: CuotaNegocio[],
  pagos: P[],
): { cuotas: CuotaNegocio[]; pagos: PagoAplicado<P>[] } {
  const trabajo = cuotas
    .map((c) => ({ ...c, pagado: 0 }))
    .sort((a, b) => a.numero - b.numero);
  const orden = pagos
    .map((p, i) => ({ p, i }))
    .sort((a, b) => a.p.fecha.localeCompare(b.p.fecha) || a.i - b.i);

  let saldoCapital = prestamo.monto;
  const aplicados: PagoAplicado<P>[] = [];

  for (const { p } of orden) {
    if (!Number.isInteger(p.monto) || p.monto <= 0) {
      throw new PagoInvalidoError("El monto del pago debe ser mayor que cero.");
    }
    const vigentes = trabajo.filter((c) => c.fechaVencimiento <= p.fecha);
    const interesPendiente = vigentes.reduce((s, c) => s + pendiente(c), 0);
    const adeudado = interesPendiente + saldoCapital;
    if (p.monto > adeudado) {
      throw new PagoInvalidoError("El monto excede lo que se debe.", adeudado);
    }

    let resto = p.monto;
    for (const c of vigentes) {
      if (resto === 0) break;
      const abono = Math.min(resto, pendiente(c));
      c.pagado += abono;
      resto -= abono;
    }
    const montoInteres = p.monto - resto;
    const montoCapital = resto;
    saldoCapital -= montoCapital;

    aplicados.push({
      ...p,
      montoInteres,
      montoCapital,
      saldoCapitalDespues: saldoCapital,
      interesPendienteDespues: vigentes.reduce((s, c) => s + pendiente(c), 0),
    });
  }

  return { cuotas: trabajo, pagos: aplicados };
}

/** Valida y reparte un pago nuevo reproduciendo el historial completo. */
export function registrarPago<P extends PagoEntrada>(
  prestamo: PrestamoNegocio,
  cuotas: CuotaNegocio[],
  pagosExistentes: P[],
  nuevo: P,
) {
  return aplicarPagos(prestamo, cuotas, [...pagosExistentes, nuevo]);
}

/** Elimina un pago y reproduce los restantes. */
export function eliminarPago<P extends PagoEntrada>(
  prestamo: PrestamoNegocio,
  cuotas: CuotaNegocio[],
  pagos: P[],
  indice: number,
) {
  return aplicarPagos(
    prestamo,
    cuotas,
    pagos.filter((_, i) => i !== indice),
  );
}
