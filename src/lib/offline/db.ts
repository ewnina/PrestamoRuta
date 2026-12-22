import Dexie, { type Table } from "dexie";
import { generarLlave } from "./cifrado";
import type { EstadoOperacion, Modelo } from "./tipos";

/** Fila de una réplica: solo `id`, `prestamoId` y `updatedAt` quedan en claro (índices); el resto va cifrado en `c`. */
export interface FilaCifrada {
  id: string;
  prestamoId?: string;
  updatedAt: string;
  c: ArrayBuffer;
}

export interface FilaOutbox {
  idOperacion: string;
  tipo: string;
  prestamoId: string;
  estado: EstadoOperacion;
  reintentos: number;
  proximoIntento: number;
  creadaEn: string;
  ultimoError?: string;
  /** Payload cifrado. */
  c: ArrayBuffer;
}

export interface FilaMeta {
  clave: string;
  valor: unknown;
}

export class LmsDB extends Dexie {
  clientes!: Table<FilaCifrada, string>;
  prestamos!: Table<FilaCifrada, string>;
  cuotas!: Table<FilaCifrada, string>;
  pagos!: Table<FilaCifrada, string>;
  configuracion!: Table<FilaCifrada, string>;
  outbox!: Table<FilaOutbox, string>;
  meta!: Table<FilaMeta, string>;
  llaves!: Table<{ id: string; llave: CryptoKey }, string>;

  private llaveEnMemoria?: CryptoKey;

  constructor(nombre = "lms") {
    super(nombre);
    this.version(1).stores({
      clientes: "id, updatedAt",
      prestamos: "id, updatedAt",
      cuotas: "id, prestamoId, updatedAt",
      pagos: "id, prestamoId, updatedAt",
      configuracion: "id",
      outbox: "idOperacion, estado, prestamoId, creadaEn",
      meta: "clave",
      llaves: "id",
    });
  }

  /** Fija la llave sin pasar por IndexedDB (tests). */
  usarLlave(llave: CryptoKey) {
    this.llaveEnMemoria = llave;
  }

  olvidarLlave() {
    this.llaveEnMemoria = undefined;
  }

  async llave(): Promise<CryptoKey> {
    if (this.llaveEnMemoria) return this.llaveEnMemoria;
    const guardada = await this.llaves.get("principal");
    if (guardada) return (this.llaveEnMemoria = guardada.llave);
    const nueva = await generarLlave();
    await this.llaves.put({ id: "principal", llave: nueva });
    return (this.llaveEnMemoria = nueva);
  }
}

const TABLAS = {
  Cliente: "clientes",
  Prestamo: "prestamos",
  Cuota: "cuotas",
  Pago: "pagos",
  Configuracion: "configuracion",
} as const;

export function tablaDe(db: LmsDB, modelo: Modelo): Table<FilaCifrada, string> {
  return db[TABLAS[modelo]];
}

// Aviso de cambios locales para que la interfaz se refresque (useSyncExternalStore).
const oyentes = new Set<() => void>();
let version = 0;

export function notificarCambios(): void {
  version += 1;
  for (const o of oyentes) o();
}
export function suscribirCambios(cb: () => void): () => void {
  oyentes.add(cb);
  return () => oyentes.delete(cb);
}
export function versionDatosLocales(): number {
  return version;
}

let instancia: LmsDB | null = null;

/** Base compartida de la aplicación (solo navegador). */
export function obtenerDb(): LmsDB {
  return (instancia ??= new LmsDB());
}

/** Borra TODOS los datos locales, la llave y el outbox. Se usa al cerrar sesión. */
export async function borrarDatosLocales(db: LmsDB = obtenerDb()): Promise<void> {
  const nombre = db.name;
  db.olvidarLlave();
  db.close();
  await Dexie.delete(nombre);
  if (db === instancia) instancia = null;
  notificarCambios();
}
