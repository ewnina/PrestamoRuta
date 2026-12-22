import { actualizarOperacion, agregarOperacion, eliminarOperacion, escribirMeta, leerMeta } from "./almacen";
import type { LmsDB } from "./db";
import { nuevaOperacionCuotas, nuevaOperacionPago } from "./outbox";
import { CLAVE_AVISOS } from "./sincronizacion";
import type { AvisoReciboDifiere, PayloadRegistrarPago } from "./tipos";

/** Captura un pago en el outbox. Devuelve la idOperacion (también sirve de número de recibo). */
export async function registrarPagoOffline(db: LmsDB, datos: PayloadRegistrarPago, idOperacion?: string): Promise<string> {
  const op = nuevaOperacionPago(datos, idOperacion);
  await agregarOperacion(db, op);
  return op.idOperacion;
}

export async function actualizarCuotasOffline(db: LmsDB, prestamoId: string): Promise<void> {
  await agregarOperacion(db, nuevaOperacionCuotas(prestamoId));
}

/** Reintento manual: vuelve a «pendiente» con el contador en cero. */
export async function reintentarOperacion(db: LmsDB, idOperacion: string): Promise<void> {
  await actualizarOperacion(db, idOperacion, { estado: "pendiente", reintentos: 0, proximoIntento: 0, ultimoError: undefined });
}

export async function descartarOperacion(db: LmsDB, idOperacion: string): Promise<void> {
  await eliminarOperacion(db, idOperacion);
}

/** «Editar monto»: reemplaza el pago por uno nuevo con el reparto recalculado y lo vuelve a encolar. */
export async function editarMontoOperacion(db: LmsDB, idOperacion: string, payload: PayloadRegistrarPago): Promise<void> {
  await actualizarOperacion(db, idOperacion, { payload, estado: "pendiente", reintentos: 0, proximoIntento: 0, ultimoError: undefined });
}

export async function descartarAviso(db: LmsDB, idOperacion: string): Promise<void> {
  const avisos = (await leerMeta<AvisoReciboDifiere[]>(db, CLAVE_AVISOS)) ?? [];
  await escribirMeta(db, CLAVE_AVISOS, avisos.filter((a) => a.idOperacion !== idOperacion));
}
