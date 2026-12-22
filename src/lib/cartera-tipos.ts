import type { CuotaNegocio, PrestamoNegocio, ResumenPrestamo } from "@/lib/negocio/tipos";

export interface PagoCartera {
  id: string;
  fecha: string;
  monto: number;
  montoInteres: number;
  montoCapital: number;
  saldoCapitalDespues: number;
  interesPendienteDespues: number;
  nota: string | null;
  idOperacion: string;
  /** Capturado sin conexión y aún no confirmado por el servidor. */
  pendiente?: boolean;
}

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
