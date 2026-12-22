import type { PagoCartera, PrestamoCartera } from "@/lib/cartera-tipos";
import { aplicarPagos } from "@/lib/negocio/aplicarPagos";
import { generarCuotas } from "@/lib/negocio/generarCuotas";
import { resumir } from "@/lib/negocio/resumir";
import { formatearMonto } from "@/lib/formato";
import { PagoInvalidoError, type CuotaNegocio, type PrestamoNegocio, type Reparto, type ResumenPrestamo } from "@/lib/negocio/tipos";
import type { OperacionOutbox } from "./tipos";

type OperacionPago = Extract<OperacionOutbox, { tipo: "registrarPago" }>;

export interface EntradaVista {
  prestamo: PrestamoNegocio;
  cuotas: CuotaNegocio[];
  pagos: PagoCartera[];
  /** Pagos capturados sin conexión y aún no confirmados. */
  pendientes: OperacionPago[];
  hoy: string;
}

export interface VistaPrestamo {
  cuotas: CuotaNegocio[];
  pagos: PagoCartera[];
  resumen: ResumenPrestamo;
  /** Los pagos pendientes ya no cuadran con los datos del servidor (alguien más pagó); se muestran solo los confirmados. */
  inconsistente: boolean;
}

/** Genera las cuotas faltantes y reproduce los pagos con el módulo puro de negocio (el mismo del servidor). */
function calcular(prestamo: PrestamoNegocio, cuotas: CuotaNegocio[], entradas: PagoCartera[], hoy: string) {
  const hasta = entradas.reduce((m, p) => (p.fecha > m ? p.fecha : m), hoy);
  const todas = [...cuotas, ...generarCuotas(prestamo, cuotas, entradas, hasta)];
  return aplicarPagos(prestamo, todas, entradas);
}

function comoEntrada(op: OperacionPago): PagoCartera {
  return {
    id: `op:${op.idOperacion}`,
    idOperacion: op.idOperacion,
    fecha: op.payload.fecha,
    monto: op.payload.monto,
    nota: op.payload.nota,
    montoInteres: 0,
    montoCapital: 0,
    saldoCapitalDespues: 0,
    interesPendienteDespues: 0,
    pendiente: true,
  };
}

const porCaptura = (ops: OperacionPago[]) => [...ops].sort((a, b) => a.creadaEn.localeCompare(b.creadaEn));

/**
 * Lo que ve el usuario = datos confirmados del servidor + pagos pendientes aplicados encima.
 * Nada de esto se guarda: se recalcula siempre, así descartar o rechazar una operación no deja
 * saldos corruptos que reconciliar.
 */
export function construirVista({ prestamo, cuotas, pagos, pendientes, hoy }: EntradaVista): VistaPrestamo {
  let inconsistente = false;
  let resultado;
  try {
    resultado = calcular(prestamo, cuotas, [...pagos, ...porCaptura(pendientes).map(comoEntrada)], hoy);
  } catch (e) {
    if (!(e instanceof PagoInvalidoError)) throw e;
    inconsistente = true;
    resultado = calcular(prestamo, cuotas, pagos, hoy);
  }

  return {
    cuotas: resultado.cuotas,
    pagos: resultado.pagos,
    resumen: resumir(prestamo, resultado.cuotas, resultado.pagos),
    inconsistente,
  };
}

/**
 * Vista previa de un pago nuevo sobre lo confirmado + lo pendiente: el reparto que se mostrará
 * (y se imprimirá en el recibo) o el motivo del rechazo, igual que validaría el servidor.
 */
export function previsualizarPago(
  e: EntradaVista,
  nuevo: { fecha: string; monto: number },
): { reparto: Reparto } | { error: string } {
  const marca = "__nuevo__";
  const entrada: PagoCartera = {
    id: marca, idOperacion: marca, fecha: nuevo.fecha, monto: nuevo.monto, nota: null,
    montoInteres: 0, montoCapital: 0, saldoCapitalDespues: 0, interesPendienteDespues: 0,
  };
  try {
    const r = calcular(e.prestamo, e.cuotas, [...e.pagos, ...porCaptura(e.pendientes).map(comoEntrada), entrada], e.hoy);
    const p = r.pagos.find((x) => x.id === marca)!;
    return {
      reparto: {
        montoInteres: p.montoInteres,
        montoCapital: p.montoCapital,
        saldoCapitalDespues: p.saldoCapitalDespues,
        interesPendienteDespues: p.interesPendienteDespues,
      },
    };
  } catch (err) {
    if (err instanceof PagoInvalidoError) {
      return { error: err.adeudado === undefined ? err.message : `${err.message} Adeudado: ${formatearMonto(err.adeudado)}.` };
    }
    throw err;
  }
}

interface Crudos {
  clientes: { id: string; nombre: string }[];
  prestamos: { id: string; numero?: number | null; clienteId: string; fecha: string; monto: number; interes: number; cuota: number }[];
  cuotas: { prestamoId: string; numero: number; fechaVencimiento: string; monto: number; pagado: number }[];
  pagos: (Omit<PagoCartera, "nota"> & { prestamoId: string; nota?: string | null })[];
  operaciones: OperacionOutbox[];
  hoy: string;
}

export type CarteraLocalItem = PrestamoCartera & {
  inconsistente: boolean;
  /** Cantidad de pagos pendientes de sincronizar de este préstamo. */
  pendientes: number;
  /** Datos CONFIRMADOS por el servidor (sin lo pendiente): base para previsualizar pagos nuevos. */
  base: { cuotas: CuotaNegocio[]; pagos: PagoCartera[] };
  opsPendientes: OperacionPago[];
};

/** Cartera completa a partir de lo replicado localmente (misma forma que cargarCartera en el servidor). */
export function construirCarteraLocal({ clientes, prestamos, cuotas, pagos, operaciones, hoy }: Crudos): CarteraLocalItem[] {
  const nombres = new Map(clientes.map((c) => [c.id, c.nombre]));
  const opsPago = operaciones.filter((o): o is OperacionPago => o.tipo === "registrarPago");

  return prestamos.map((p) => {
    const negocio: PrestamoNegocio = { fecha: p.fecha, monto: p.monto, interes: p.interes, cuota: p.cuota };
    const cs = cuotas
      .filter((c) => c.prestamoId === p.id)
      .map(({ numero, fechaVencimiento, monto, pagado }) => ({ numero, fechaVencimiento, monto, pagado }))
      .sort((a, b) => a.numero - b.numero);
    const ps: PagoCartera[] = pagos
      .filter((x) => x.prestamoId === p.id)
      .map((x) => ({ ...x, nota: x.nota ?? null }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    const pendientes = opsPago.filter((o) => o.payload.prestamoId === p.id);
    const vista = construirVista({ prestamo: negocio, cuotas: cs, pagos: ps, pendientes, hoy });

    return {
      id: p.id,
      numero: p.numero ?? null,
      clienteId: p.clienteId,
      clienteNombre: nombres.get(p.clienteId) ?? "(cliente eliminado)",
      prestamo: negocio,
      cuotas: vista.cuotas,
      pagos: vista.pagos,
      resumen: vista.resumen,
      inconsistente: vista.inconsistente,
      pendientes: pendientes.length,
      base: { cuotas: cs, pagos: ps },
      opsPendientes: pendientes,
    };
  });
}
