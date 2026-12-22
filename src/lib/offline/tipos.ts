import type { Reparto } from "@/lib/negocio/tipos";

/** Modelos replicados desde el servidor. Solo lectura local: lo escrito offline vive en el outbox. */
export const MODELOS = ["Cliente", "Prestamo", "Cuota", "Pago", "Configuracion"] as const;
export type Modelo = (typeof MODELOS)[number];

/** Registro remoto ya normalizado: siempre trae `id` y `updatedAt` (ISO). */
export interface RegistroRemoto {
  id: string;
  updatedAt: string;
  [campo: string]: unknown;
}

export type EstadoOperacion = "pendiente" | "enviando" | "error" | "conflicto";

export interface PayloadRegistrarPago {
  prestamoId: string;
  fecha: string;
  /** Centavos. */
  monto: number;
  nota: string | null;
  /** Reparto calculado localmente al capturar el pago (para detectar diferencias tras sincronizar). */
  reparto: Reparto;
}

export interface PayloadActualizarCuotas {
  prestamoId: string;
}

export type OperacionOutbox =
  | OperacionBase<"registrarPago", PayloadRegistrarPago>
  | OperacionBase<"actualizarCuotas", PayloadActualizarCuotas>;

interface OperacionBase<T extends string, P> {
  /** UUID generado en el cliente: clave de idempotencia en el servidor. */
  idOperacion: string;
  tipo: T;
  payload: P;
  /** ISO de la captura local. */
  creadaEn: string;
  estado: EstadoOperacion;
  reintentos: number;
  /** Epoch ms a partir del cual puede reintentarse (backoff). */
  proximoIntento: number;
  ultimoError?: string;
}

/** Aviso: el recibo impreso sin conexión difiere de los saldos definitivos del servidor. */
export interface AvisoReciboDifiere {
  idOperacion: string;
  prestamoId: string;
  creadoEn: string;
  /** Lo que se imprimió offline. */
  impreso: Reparto;
  /** Lo que quedó definitivo en el servidor. */
  definitivo: Reparto;
}

export class ErrorRemoto extends Error {
  constructor(
    /** red: reintentar luego · negocio: el servidor rechazó la operación · auth: sesión inválida */
    readonly tipo: "red" | "negocio" | "auth",
    mensaje: string,
  ) {
    super(mensaje);
    this.name = "ErrorRemoto";
  }
}

/** Acceso al servidor (Amplify en producción, un doble en los tests). */
export interface Remoto {
  /** Registros con `updatedAt >= desde` (todos si `desde` es null). */
  leerCambios(modelo: Modelo, desde: string | null): Promise<RegistroRemoto[]>;
  /** Todos los ids vigentes (para detectar registros eliminados en el servidor). */
  leerIds(modelo: Modelo): Promise<string[]>;
  /** Ejecuta una operación del outbox. Lanza ErrorRemoto si falla. */
  ejecutar(op: OperacionOutbox): Promise<void>;
}

export interface ResumenSincronizacion {
  enviadas: number;
  conflictos: number;
  pendientes: number;
  recibidos: number;
  error?: "red" | "auth";
}
