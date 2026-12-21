import type {
  CuotaNegocio,
  EstadoPrestamo,
  PagoEntrada,
  PrestamoNegocio,
  Reparto,
  ResumenPrestamo,
} from "./tipos";

/**
 * ÚNICA fuente de saldos, interés pendiente, atraso, etapa y estado.
 * Nada de esto se guarda: se deriva de Cuotas y Pagos. Usa los campos persistidos
 * (`cuota.pagado`, `pago.montoCapital`), que mantiene `aplicarPagos`.
 */
export function resumir(
  prestamo: PrestamoNegocio,
  cuotas: CuotaNegocio[],
  pagos: (PagoEntrada & Pick<Reparto, "montoCapital">)[],
): ResumenPrestamo {
  const capitalAbonado = pagos.reduce((s, p) => s + p.montoCapital, 0);
  const saldoCapital = prestamo.monto - capitalAbonado;
  const pendientes = cuotas.filter((c) => c.monto - c.pagado > 0);
  const interesPendiente = pendientes.reduce((s, c) => s + (c.monto - c.pagado), 0);
  const atrasado = pendientes.length > 0;

  const estado: EstadoPrestamo =
    saldoCapital === 0 && interesPendiente === 0 ? "Saldado" : atrasado ? "Atrasado" : "Al día";

  return {
    saldoCapital,
    interesPendiente,
    capitalAbonado,
    mesesAtraso: pendientes.length,
    atrasado,
    etapa: capitalAbonado * 2 >= prestamo.monto ? 2 : 1,
    estado,
    totalPagado: pagos.reduce((s, p) => s + p.monto, 0),
  };
}
