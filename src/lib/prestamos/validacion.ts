import { z } from "zod";
import { pesosACentavos } from "@/lib/formato";

export const MONTO_MAXIMO_CENTAVOS = 99_999_999_900;

export const prestamoSchema = z.object({
  clienteId: z.string().trim().min(1, "Selecciona un cliente."),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "La fecha no es válida."),
  monto: z
    .string()
    .transform((v, ctx) => {
      const c = pesosACentavos(v);
      if (c === null || c <= 0) {
        ctx.addIssue({ code: "custom", message: "El monto debe ser mayor que 0 (máx. 2 decimales)." });
        return z.NEVER;
      }
      if (c > MONTO_MAXIMO_CENTAVOS) {
        ctx.addIssue({ code: "custom", message: "El monto no puede exceder 999,999,999." });
        return z.NEVER;
      }
      return c;
    }),
  interes: z
    .string()
    .transform((v, ctx) => {
      const n = Number(v.trim());
      if (v.trim() === "" || !Number.isFinite(n) || n < 0 || n > 100 || Math.round(n * 100) / 100 !== n) {
        ctx.addIssue({ code: "custom", message: "El interés debe estar entre 0 y 100 (máx. 2 decimales)." });
        return z.NEVER;
      }
      return n;
    }),
});

export type DatosPrestamo = z.infer<typeof prestamoSchema>;

export function validarPrestamo(valores: Record<string, string>) {
  const r = prestamoSchema.safeParse(valores);
  if (r.success) return { datos: r.data };
  const errores: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const campo = String(issue.path[0]);
    if (!errores[campo]) errores[campo] = issue.message;
  }
  return { errores };
}
