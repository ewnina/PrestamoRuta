import { PERFILES, type PaginaCodigos, type PerfilImpresora } from "./escpos";
import type { OpcionesImpresion } from "./recibo";

export type TipoAdaptador = "ble" | "html" | "rawbt";

/** Ajustes propios de CADA dispositivo (la impresora emparejada no se comparte entre equipos). */
export interface AjustesImpresora {
  adaptador: TipoAdaptador;
  perfil: PerfilImpresora;
  columnas: number;
  paginaCodigos: PaginaCodigos;
  /** Tamaño de fragmento BLE en bytes (20–180). */
  chunk: number;
  /** Pausa entre fragmentos en ms. */
  pausaMs: number;
  cortarPapel: boolean;
  lineasFinales: number;
  dispositivoId?: string;
  dispositivoNombre?: string;
}

const CLAVE = "lms.impresora";
const PAGINAS: PaginaCodigos[] = ["cp437", "cp850", "cp858", "cp1252"];

export function ajustesPorPerfil(perfil: PerfilImpresora): AjustesImpresora {
  const p = PERFILES[perfil];
  return {
    adaptador: "ble",
    perfil,
    columnas: p.columnas,
    paginaCodigos: p.paginaCodigos,
    chunk: 100,
    pausaMs: 30,
    cortarPapel: p.corte !== "ninguno",
    lineasFinales: 4,
  };
}

const limitar = (v: unknown, min: number, max: number, defecto: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : defecto;
};

/** Sanea lo leído de localStorage o de un formulario: nunca devuelve valores fuera de rango. */
export function normalizarAjustes(crudo: Partial<Record<keyof AjustesImpresora, unknown>> | null): AjustesImpresora {
  const perfil = (crudo?.perfil as PerfilImpresora) in PERFILES ? (crudo!.perfil as PerfilImpresora) : "termica58";
  const base = ajustesPorPerfil(perfil);
  if (!crudo) return base;
  return {
    adaptador: (["ble", "html", "rawbt"] as const).find((a) => a === crudo.adaptador) ?? base.adaptador,
    perfil,
    columnas: limitar(crudo.columnas, 20, 80, base.columnas),
    paginaCodigos: PAGINAS.find((p) => p === crudo.paginaCodigos) ?? base.paginaCodigos,
    chunk: limitar(crudo.chunk, 20, 180, base.chunk),
    pausaMs: limitar(crudo.pausaMs, 0, 500, base.pausaMs),
    cortarPapel: typeof crudo.cortarPapel === "boolean" ? crudo.cortarPapel : base.cortarPapel,
    lineasFinales: limitar(crudo.lineasFinales, 0, 30, base.lineasFinales),
    dispositivoId: typeof crudo.dispositivoId === "string" ? crudo.dispositivoId : undefined,
    dispositivoNombre: typeof crudo.dispositivoNombre === "string" ? crudo.dispositivoNombre : undefined,
  };
}

export function cargarAjustes(): AjustesImpresora {
  if (typeof localStorage === "undefined") return ajustesPorPerfil("termica58");
  try {
    const texto = localStorage.getItem(CLAVE);
    return normalizarAjustes(texto ? JSON.parse(texto) : null);
  } catch {
    return ajustesPorPerfil("termica58");
  }
}

// Almacén externo para useSyncExternalStore: la instantánea debe ser estable entre lecturas.
const oyentes = new Set<() => void>();
let cache: AjustesImpresora | null = null;
const AJUSTES_SERVIDOR = ajustesPorPerfil("termica58");

export function guardarAjustes(a: AjustesImpresora): AjustesImpresora {
  const limpio = normalizarAjustes(a);
  if (typeof localStorage !== "undefined") localStorage.setItem(CLAVE, JSON.stringify(limpio));
  cache = limpio;
  for (const o of oyentes) o();
  return limpio;
}

export function instantaneaAjustes(): AjustesImpresora {
  return (cache ??= cargarAjustes());
}

export function instantaneaAjustesServidor(): AjustesImpresora {
  return AJUSTES_SERVIDOR;
}

/** Notifica también los cambios hechos desde otra pestaña. */
export function suscribirAjustes(cb: () => void): () => void {
  oyentes.add(cb);
  const alCambiarStorage = (e: StorageEvent) => {
    if (e.key === CLAVE) {
      cache = null;
      cb();
    }
  };
  window.addEventListener("storage", alCambiarStorage);
  return () => {
    oyentes.delete(cb);
    window.removeEventListener("storage", alCambiarStorage);
  };
}

export function opcionesImpresion(a: AjustesImpresora): OpcionesImpresion {
  return {
    columnas: a.columnas,
    paginaCodigos: a.paginaCodigos,
    corte: PERFILES[a.perfil].corte === "ninguno" ? "esc-m" : PERFILES[a.perfil].corte,
    cortarPapel: a.cortarPapel,
    lineasFinales: a.lineasFinales,
  };
}
