import { aplicarPagos } from "./aplicarPagos";
import { mitadCuota } from "./dinero";
import { agregarMeses } from "./fechas";
import type { CuotaNegocio, FechaISO, PagoEntrada, PrestamoNegocio } from "./tipos";

/**
 * Devuelve SOLO las cuotas nuevas (aniversarios de `prestamo.fecha` hasta `hasta`, inclusive).
 * Idempotente: nunca modifica ni repite cuotas existentes.
 *
 * Monto de cada cuota nueva, según el capital abonado con pagos ANTERIORES a su vencimiento:
 * < 50% del capital original -> `prestamo.cuota` (etapa 1); >= 50% -> cuota / 2 (etapa 2).
 * Se detiene si el capital ya está saldado antes de ese vencimiento.
 */
export function generarCuotas(
  prestamo: PrestamoNegocio,
  existentes: CuotaNegocio[],
  pagos: PagoEntrada[],
  hasta: FechaISO,
): CuotaNegocio[] {
  const nuevas: CuotaNegocio[] = [];
  let numero = existentes.reduce((max, c) => Math.max(max, c.numero), 0);

  for (;;) {
    numero += 1;
    const vencimiento = agregarMeses(prestamo.fecha, numero);
    if (vencimiento > hasta) break;

    const previos = pagos.filter((p) => p.fecha < vencimiento);
    const { pagos: aplicados } = aplicarPagos(prestamo, [...existentes, ...nuevas], previos);
    const capitalAbonado = aplicados.reduce((s, p) => s + p.montoCapital, 0);
    if (capitalAbonado >= prestamo.monto) break;

    const monto = capitalAbonado * 2 >= prestamo.monto ? mitadCuota(prestamo.cuota) : prestamo.cuota;
    nuevas.push({ numero, fechaVencimiento: vencimiento, monto, pagado: 0 });
  }

  return nuevas;
}
