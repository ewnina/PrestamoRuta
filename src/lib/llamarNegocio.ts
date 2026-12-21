import "server-only";

type Respuesta = { data?: unknown; errors?: readonly { message: string }[] | null };

/** Interpreta la respuesta de una mutación de la Lambda (a.json()): devuelve el objeto o el error. */
export function resultadoNegocio<T>(r: Respuesta): { ok: true; datos: T } | { ok: false; error: string } {
  if (r.errors?.length) {
    const mensaje = r.errors[0].message;
    // Mensajes de negocio (en español) viajan tal cual; los técnicos se enmascaran.
    const esNegocio = /^[A-ZÁÉÍÓÚÑ]/.test(mensaje) && !/lambda|appsync|dynamodb|unauthorized/i.test(mensaje);
    return { ok: false, error: esNegocio ? mensaje : "No se pudo completar la operación. Inténtalo de nuevo." };
  }
  const d = r.data;
  return { ok: true, datos: (typeof d === "string" ? JSON.parse(d) : d) as T };
}
