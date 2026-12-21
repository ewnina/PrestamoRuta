"use server";

import { revalidatePath } from "next/cache";
import { clienteDatos, requerirAdmin, requerirSesion } from "@/lib/amplify-data";
import { resultadoNegocio } from "@/lib/llamarNegocio";

export async function registrarPagoAction(entrada: {
  prestamoId: string;
  fecha: string;
  montoCentavos: number;
  nota: string;
  idOperacion: string;
}): Promise<{ error?: string; pagoId?: string }> {
  await requerirSesion();
  const r = resultadoNegocio<{ pagoId: string }>(
    await clienteDatos().mutations.registrarPago({
      prestamoId: entrada.prestamoId,
      fecha: entrada.fecha,
      monto: entrada.montoCentavos,
      nota: entrada.nota.trim() || null,
      idOperacion: entrada.idOperacion,
    }),
  );
  if (!r.ok) return { error: r.error };
  revalidatePath(`/pagos/${entrada.prestamoId}`);
  revalidatePath(`/prestamos/${entrada.prestamoId}`);
  revalidatePath("/cobranza");
  return { pagoId: r.datos.pagoId };
}

export async function eliminarPagoAction(prestamoId: string, pagoId: string): Promise<{ error?: string }> {
  await requerirAdmin();
  const r = resultadoNegocio<{ eliminado: boolean }>(await clienteDatos().mutations.eliminarPago({ pagoId }));
  if (!r.ok) return { error: r.error };
  revalidatePath(`/pagos/${prestamoId}`);
  revalidatePath(`/prestamos/${prestamoId}`);
  revalidatePath("/cobranza");
  return {};
}
