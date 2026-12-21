/** Fecha ISO `YYYY-MM-DD`. Montos en centavos enteros. */
export type FechaISO = string;

export interface PrestamoNegocio {
  fecha: FechaISO;
  /** Capital original, en centavos. */
  monto: number;
  /** Interés mensual en % (ej. 5 o 2.5). */
  interes: number;
  /** Cuota mensual de la etapa 1, en centavos: round2(monto × interes / 100). */
  cuota: number;
}

export interface CuotaNegocio {
  numero: number;
  fechaVencimiento: FechaISO;
  monto: number;
  pagado: number;
}

export interface PagoEntrada {
  fecha: FechaISO;
  monto: number;
}

export interface Reparto {
  montoInteres: number;
  montoCapital: number;
  saldoCapitalDespues: number;
  interesPendienteDespues: number;
}

export type PagoAplicado<P extends PagoEntrada = PagoEntrada> = P & Reparto;

export type EstadoPrestamo = "Saldado" | "Atrasado" | "Al día";

export interface ResumenPrestamo {
  saldoCapital: number;
  interesPendiente: number;
  capitalAbonado: number;
  mesesAtraso: number;
  atrasado: boolean;
  etapa: 1 | 2;
  estado: EstadoPrestamo;
  totalPagado: number;
}

export class PagoInvalidoError extends Error {
  constructor(
    message: string,
    readonly adeudado?: number,
  ) {
    super(message);
    this.name = "PagoInvalidoError";
  }
}
