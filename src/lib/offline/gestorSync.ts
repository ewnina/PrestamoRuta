import { leerMeta, escribirMeta, listarOperaciones } from "./almacen";
import { borrarDatosLocales, obtenerDb, suscribirCambios } from "./db";
import { remotoAmplify } from "./remotoAmplify";
import { CLAVE_ULTIMA_SYNC, sincronizar } from "./sincronizacion";

export interface EstadoSync {
  enLinea: boolean;
  sincronizando: boolean;
  pendientes: number;
  ultimaSync?: string;
  error?: "red" | "auth" | "otro";
}

const INICIAL: EstadoSync = { enLinea: true, sincronizando: false, pendientes: 0 };
let estado: EstadoSync = INICIAL;
const oyentes = new Set<() => void>();
let iniciado = false;
const INTERVALO_MS = 5 * 60_000;

function fijar(parcial: Partial<EstadoSync>) {
  estado = { ...estado, ...parcial };
  for (const o of oyentes) o();
}

export const suscribirEstado = (cb: () => void) => {
  oyentes.add(cb);
  return () => oyentes.delete(cb);
};
export const leerEstado = () => estado;
export const leerEstadoServidor = () => INICIAL;

async function refrescarContadores() {
  try {
    const db = obtenerDb();
    fijar({
      pendientes: (await listarOperaciones(db)).length,
      ultimaSync: await leerMeta<string>(db, CLAVE_ULTIMA_SYNC),
    });
  } catch {
    /* la base puede estar cerrada durante el cierre de sesión */
  }
}

export async function sincronizarAhora(conciliar = false): Promise<void> {
  const enLinea = typeof navigator === "undefined" ? true : navigator.onLine;
  fijar({ enLinea });
  if (!enLinea) return refrescarContadores();

  fijar({ sincronizando: true });
  try {
    const r = await sincronizar(obtenerDb(), remotoAmplify, { conciliar });
    fijar({ error: r.error });
  } catch {
    fijar({ error: "otro" });
  } finally {
    fijar({ sincronizando: false });
    await refrescarContadores();
  }
}

/** Pide al navegador una sincronización en segundo plano (no existe en iOS/Safari: ahí solo hay los otros disparadores). */
export async function pedirBackgroundSync(): Promise<void> {
  try {
    const registro = await navigator.serviceWorker?.ready;
    const sync = (registro as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } } | undefined)?.sync;
    await sync?.register("lms-sync");
  } catch {
    /* sin Background Sync */
  }
}

/** Tras encolar una operación: intenta enviar ya y deja registrada la sincronización en segundo plano. */
export function alEncolarOperacion(): void {
  void pedirBackgroundSync();
  void sincronizarAhora();
}

/**
 * Si el usuario que inicia sesión no es el dueño de los datos locales, se borran antes de sincronizar:
 * en un equipo compartido nadie debe ver datos (ni cola pendiente) de otra persona.
 */
export async function asegurarUsuario(email: string): Promise<void> {
  const db = obtenerDb();
  const dueno = await leerMeta<string>(db, "usuario");
  if (dueno && dueno.toLowerCase() !== email.toLowerCase()) {
    await borrarDatosLocales();
    await escribirMeta(obtenerDb(), "usuario", email);
  } else if (!dueno) {
    await escribirMeta(db, "usuario", email);
  }
}

/**
 * Los disparadores se registran una sola vez por pestaña; la sincronización inicial (y la
 * verificación del dueño de los datos) se repite en cada inicio de sesión.
 */
export function iniciarGestorSync(email: string | null): void {
  if (typeof window === "undefined") return;

  if (!iniciado) {
    iniciado = true;
    // Evita que Safari/iOS u otros navegadores purguen IndexedDB sin avisar.
    void navigator.storage?.persist?.();

    window.addEventListener("online", () => void sincronizarAhora());
    window.addEventListener("offline", () => fijar({ enLinea: false }));
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") void sincronizarAhora();
    });
    navigator.serviceWorker?.addEventListener("message", (e) => {
      if (e.data?.type === "LMS_SYNC") void sincronizarAhora();
    });
    suscribirCambios(() => void refrescarContadores());
    setInterval(() => {
      if (document.visibilityState === "visible") void sincronizarAhora();
    }, INTERVALO_MS);
  }

  fijar({ enLinea: navigator.onLine });
  // Sin usuario conocido (pantalla /offline) NUNCA se verifica el dueño: eso podría borrar datos y cola.
  if (email) void asegurarUsuario(email).then(() => sincronizarAhora(true));
  else void sincronizarAhora();
}

/** Para el cierre de sesión: cuántas operaciones se perderían. */
export async function contarPendientes(): Promise<number> {
  try {
    return (await listarOperaciones(obtenerDb())).length;
  } catch {
    return 0;
  }
}
