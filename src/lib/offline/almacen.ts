import { cifrar, descifrar } from "./cifrado";
import { notificarCambios, tablaDe, type FilaCifrada, type FilaOutbox, type LmsDB } from "./db";
import type { Modelo, OperacionOutbox, RegistroRemoto } from "./tipos";

// ---------- Réplica de datos ----------

export async function guardarRegistros(db: LmsDB, modelo: Modelo, registros: RegistroRemoto[]): Promise<void> {
  if (registros.length === 0) return;
  const llave = await db.llave();
  const filas: FilaCifrada[] = await Promise.all(
    registros.map(async (r) => ({
      id: r.id,
      prestamoId: typeof r.prestamoId === "string" ? r.prestamoId : undefined,
      updatedAt: r.updatedAt,
      c: await cifrar(llave, r),
    })),
  );
  await tablaDe(db, modelo).bulkPut(filas);
  notificarCambios();
}

export async function leerRegistros<T = RegistroRemoto>(db: LmsDB, modelo: Modelo): Promise<T[]> {
  const filas = await tablaDe(db, modelo).toArray();
  if (filas.length === 0) return [];
  const llave = await db.llave();
  return Promise.all(filas.map((f) => descifrar<T>(llave, f.c)));
}

export async function idsLocales(db: LmsDB, modelo: Modelo): Promise<string[]> {
  return (await tablaDe(db, modelo).toCollection().primaryKeys()) as string[];
}

export async function eliminarRegistros(db: LmsDB, modelo: Modelo, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await tablaDe(db, modelo).bulkDelete(ids);
  notificarCambios();
}

// ---------- Metadatos (cursores de sincronización, usuario, avisos) ----------

export async function leerMeta<T>(db: LmsDB, clave: string): Promise<T | undefined> {
  return (await db.meta.get(clave))?.valor as T | undefined;
}

export async function escribirMeta(db: LmsDB, clave: string, valor: unknown): Promise<void> {
  await db.meta.put({ clave, valor });
  notificarCambios();
}

// ---------- Outbox ----------

type Cuerpo = Pick<OperacionOutbox, "payload">;

const prestamoIdDe = (op: OperacionOutbox) => op.payload.prestamoId;

async function aFila(db: LmsDB, op: OperacionOutbox): Promise<FilaOutbox> {
  const cuerpo: Cuerpo = { payload: op.payload };
  return {
    idOperacion: op.idOperacion,
    tipo: op.tipo,
    prestamoId: prestamoIdDe(op),
    estado: op.estado,
    reintentos: op.reintentos,
    proximoIntento: op.proximoIntento,
    creadaEn: op.creadaEn,
    ultimoError: op.ultimoError,
    c: await cifrar(await db.llave(), cuerpo),
  };
}

export async function agregarOperacion(db: LmsDB, op: OperacionOutbox): Promise<void> {
  await db.outbox.put(await aFila(db, op));
  notificarCambios();
}

export async function listarOperaciones(db: LmsDB): Promise<OperacionOutbox[]> {
  const filas = await db.outbox.orderBy("creadaEn").toArray();
  if (filas.length === 0) return [];
  const llave = await db.llave();
  return Promise.all(
    filas.map(async (f) => {
      const { payload } = await descifrar<Cuerpo>(llave, f.c);
      return {
        idOperacion: f.idOperacion,
        tipo: f.tipo,
        payload,
        creadaEn: f.creadaEn,
        estado: f.estado,
        reintentos: f.reintentos,
        proximoIntento: f.proximoIntento,
        ultimoError: f.ultimoError,
      } as OperacionOutbox;
    }),
  );
}

/** Actualiza campos de la operación; si cambia el payload se vuelve a cifrar. */
export async function actualizarOperacion(
  db: LmsDB,
  idOperacion: string,
  cambios: Partial<Pick<OperacionOutbox, "estado" | "reintentos" | "proximoIntento" | "ultimoError" | "payload">>,
): Promise<void> {
  const fila = await db.outbox.get(idOperacion);
  if (!fila) return;
  const nueva: Partial<FilaOutbox> = {};
  if (cambios.estado !== undefined) nueva.estado = cambios.estado;
  if (cambios.reintentos !== undefined) nueva.reintentos = cambios.reintentos;
  if (cambios.proximoIntento !== undefined) nueva.proximoIntento = cambios.proximoIntento;
  if ("ultimoError" in cambios) nueva.ultimoError = cambios.ultimoError;
  if (cambios.payload) {
    nueva.c = await cifrar(await db.llave(), { payload: cambios.payload } satisfies Cuerpo);
    nueva.prestamoId = (cambios.payload as { prestamoId: string }).prestamoId;
  }
  await db.outbox.update(idOperacion, nueva);
  notificarCambios();
}

export async function eliminarOperacion(db: LmsDB, idOperacion: string): Promise<void> {
  await db.outbox.delete(idOperacion);
  notificarCambios();
}
