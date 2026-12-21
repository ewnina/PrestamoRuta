import type { FechaISO } from "./tipos";

/** Fecha de hoy en República Dominicana (UTC-4, sin horario de verano), no la del servidor. */
export function hoyRD(ahora: Date = new Date()): FechaISO {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santo_Domingo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
}
