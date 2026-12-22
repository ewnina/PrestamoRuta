import {
  actualizarOperacion,
  eliminarOperacion,
  eliminarRegistros,
  escribirMeta,
  guardarRegistros,
  idsLocales,
  leerMeta,
  leerRegistros,
  listarOperaciones,
} from "./almacen";
import type { LmsDB } from "./db";
import { MAX_REINTENTOS, esperaBackoff, seleccionarEnvio } from "./outbox";
import {
  ErrorRemoto,
  MODELOS,
  type AvisoReciboDifiere,
  type OperacionOutbox,
  type PayloadRegistrarPago,
  type Remoto,
  type ResumenSincronizacion,
} from "./tipos";

export interface OpcionesSincronizacion {
  ahora?: () => number;
  /** También elimina localmente lo que ya no existe en el servidor (más costoso). */
  conciliar?: boolean;
}

const claveCursor = (m: string) => `cursor:${m}`;
export const CLAVE_AVISOS = "avisos";
export const CLAVE_ULTIMA_SYNC = "ultimaSync";
export const CLAVE_ULTIMA_CONCILIACION = "ultimaConciliacion";

/** Cada cuánto se concilian eliminaciones del servidor (en ms). */
export const INTERVALO_CONCILIACION = 6 * 60 * 60 * 1000;

let enCurso: Promise<ResumenSincronizacion> | null = null;

/** Una sola sincronización a la vez por pestaña (varias pestañas son seguras: el servidor es idempotente). */
export function sincronizar(db: LmsDB, remoto: Remoto, opciones: OpcionesSincronizacion = {}): Promise<ResumenSincronizacion> {
  if (enCurso) return enCurso;
  enCurso = ejecutarSincronizacion(db, remoto, opciones).finally(() => {
    enCurso = null;
  });
  return enCurso;
}

async function ejecutarSincronizacion(
  db: LmsDB,
  remoto: Remoto,
  { ahora = Date.now, conciliar = false }: OpcionesSincronizacion,
): Promise<ResumenSincronizacion> {
  const resumen: ResumenSincronizacion = { enviadas: 0, conflictos: 0, pendientes: 0, recibidos: 0 };

  // Un «enviando» que quedó huérfano (la app se cerró a medio envío) vuelve a la cola.
  for (const op of await listarOperaciones(db)) {
    if (op.estado === "enviando") await actualizarOperacion(db, op.idOperacion, { estado: "pendiente", proximoIntento: 0 });
  }

  const exitosas = await enviarOutbox(db, remoto, resumen, ahora);
  if (resumen.error !== "auth") await traerCambios(db, remoto, resumen, conciliar, ahora);
  if (exitosas.length > 0 && !resumen.error) await detectarDiferencias(db, exitosas);

  resumen.pendientes = (await listarOperaciones(db)).length;
  if (!resumen.error) await escribirMeta(db, CLAVE_ULTIMA_SYNC, new Date(ahora()).toISOString());
  return resumen;
}

async function enviarOutbox(db: LmsDB, remoto: Remoto, resumen: ResumenSincronizacion, ahora: () => number) {
  const exitosas: OperacionOutbox[] = [];

  for (;;) {
    const candidatas = seleccionarEnvio(await listarOperaciones(db), ahora());
    if (candidatas.length === 0) break;

    for (const op of candidatas) {
      await actualizarOperacion(db, op.idOperacion, { estado: "enviando" });
      try {
        await remoto.ejecutar(op);
        await eliminarOperacion(db, op.idOperacion);
        resumen.enviadas += 1;
        exitosas.push(op);
      } catch (e) {
        const tipo = e instanceof ErrorRemoto ? e.tipo : "desconocido";
        const mensaje = e instanceof Error ? e.message : "Error desconocido.";

        if (tipo === "red" || tipo === "auth") {
          // Sin conexión o sesión caducada: no es culpa de la operación, no cuenta como reintento.
          await actualizarOperacion(db, op.idOperacion, {
            estado: "pendiente",
            proximoIntento: ahora() + esperaBackoff(op.reintentos),
            ultimoError: tipo === "auth" ? "Sesión caducada. Inicia sesión de nuevo." : "Sin conexión con el servidor.",
          });
          resumen.error = tipo;
          return exitosas;
        }
        if (tipo === "negocio") {
          await actualizarOperacion(db, op.idOperacion, { estado: "conflicto", ultimoError: mensaje });
          resumen.conflictos += 1;
        } else {
          const reintentos = op.reintentos + 1;
          await actualizarOperacion(db, op.idOperacion, {
            estado: reintentos >= MAX_REINTENTOS ? "error" : "pendiente",
            reintentos,
            proximoIntento: ahora() + esperaBackoff(reintentos),
            ultimoError: "Error inesperado al sincronizar.",
          });
        }
      }
    }
  }
  return exitosas;
}

async function traerCambios(
  db: LmsDB,
  remoto: Remoto,
  resumen: ResumenSincronizacion,
  conciliarSolicitado: boolean,
  ahora: () => number,
) {
  const ultimaConciliacion = (await leerMeta<number>(db, CLAVE_ULTIMA_CONCILIACION)) ?? 0;
  const conciliar = conciliarSolicitado || ahora() - ultimaConciliacion > INTERVALO_CONCILIACION;

  try {
    for (const modelo of MODELOS) {
      const cursor = (await leerMeta<string>(db, claveCursor(modelo))) ?? null;
      const cambios = await remoto.leerCambios(modelo, cursor);
      if (cambios.length > 0) {
        await guardarRegistros(db, modelo, cambios);
        resumen.recibidos += cambios.length;
        const maximo = cambios.reduce((m, r) => (r.updatedAt > m ? r.updatedAt : m), cursor ?? "");
        await escribirMeta(db, claveCursor(modelo), maximo);
      }
      if (conciliar) {
        const vigentes = new Set(await remoto.leerIds(modelo));
        const sobrantes = (await idsLocales(db, modelo)).filter((id) => !vigentes.has(id));
        await eliminarRegistros(db, modelo, sobrantes);
      }
    }
    if (conciliar) await escribirMeta(db, CLAVE_ULTIMA_CONCILIACION, ahora());
  } catch (e) {
    if (e instanceof ErrorRemoto && (e.tipo === "red" || e.tipo === "auth")) resumen.error = e.tipo;
    else throw e;
  }
}

/** Si el reparto que se imprimió sin conexión difiere del definitivo, se deja un aviso para reimprimir. */
async function detectarDiferencias(db: LmsDB, exitosas: OperacionOutbox[]) {
  const pagosOp = exitosas.filter((o): o is Extract<OperacionOutbox, { tipo: "registrarPago" }> => o.tipo === "registrarPago");
  if (pagosOp.length === 0) return;

  const pagos = await leerRegistros<{ idOperacion?: string } & PayloadRegistrarPago["reparto"]>(db, "Pago");
  const porOperacion = new Map(pagos.map((p) => [p.idOperacion, p]));
  const avisos = (await leerMeta<AvisoReciboDifiere[]>(db, CLAVE_AVISOS)) ?? [];
  const cantidadPrevia = avisos.length;

  for (const op of pagosOp) {
    const definitivo = porOperacion.get(op.idOperacion);
    if (!definitivo) continue;
    const r = op.payload.reparto;
    const igual =
      r.montoInteres === definitivo.montoInteres &&
      r.montoCapital === definitivo.montoCapital &&
      r.saldoCapitalDespues === definitivo.saldoCapitalDespues &&
      r.interesPendienteDespues === definitivo.interesPendienteDespues;
    if (!igual && !avisos.some((a) => a.idOperacion === op.idOperacion)) {
      avisos.push({
        idOperacion: op.idOperacion,
        prestamoId: op.payload.prestamoId,
        creadoEn: new Date().toISOString(),
        impreso: r,
        definitivo: {
          montoInteres: definitivo.montoInteres,
          montoCapital: definitivo.montoCapital,
          saldoCapitalDespues: definitivo.saldoCapitalDespues,
          interesPendienteDespues: definitivo.interesPendienteDespues,
        },
      });
    }
  }
  if (avisos.length > cantidadPrevia) await escribirMeta(db, CLAVE_AVISOS, avisos);
}
