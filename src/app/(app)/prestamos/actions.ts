"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clienteDatos, requerirAdmin, requerirSesion } from "@/lib/amplify-data";
import { cargarPrestamo } from "@/lib/cartera";
import { buscarClientes, type ClienteOpcion } from "@/lib/clientes/consultas";
import { resultadoNegocio } from "@/lib/llamarNegocio";
import { calcularCuota } from "@/lib/negocio/dinero";
import { validarPrestamo } from "@/lib/prestamos/validacion";

export interface EstadoPrestamo {
  error?: string;
  errores?: Record<string, string>;
  valores?: Record<string, string>;
}

const CAMPOS = ["clienteId", "fecha", "monto", "interes", "idOperacion"] as const;

function leer(formData: FormData) {
  const v: Record<string, string> = {};
  for (const c of CAMPOS) v[c] = String(formData.get(c) ?? "");
  return v;
}

export async function buscarClientesAction(q: string): Promise<ClienteOpcion[]> {
  await requerirAdmin();
  return buscarClientes(q);
}

export async function crearPrestamoAction(_prev: EstadoPrestamo, formData: FormData): Promise<EstadoPrestamo> {
  await requerirAdmin();
  const valores = leer(formData);
  const { datos, errores } = validarPrestamo(valores);
  if (!datos) return { errores, valores };
  if (!valores.idOperacion) return { error: "Falta el identificador de la operación.", valores };

  const r = resultadoNegocio<{ prestamoId: string }>(
    await clienteDatos().mutations.crearPrestamo({ ...datos, idOperacion: valores.idOperacion }),
  );
  if (!r.ok) return { error: r.error, valores };

  revalidatePath("/prestamos");
  redirect(`/prestamos/${r.datos.prestamoId}`);
}

export async function actualizarPrestamoAction(
  id: string,
  _prev: EstadoPrestamo,
  formData: FormData,
): Promise<EstadoPrestamo> {
  await requerirAdmin();
  const valores = leer(formData);
  const actual = await cargarPrestamo(id);
  if (!actual) return { error: "El préstamo no existe.", valores };

  const bloqueado = actual.cuotas.length > 0 || actual.pagos.length > 0;
  const { datos, errores } = validarPrestamo(
    bloqueado
      ? {
          ...valores,
          fecha: actual.prestamo.fecha,
          monto: (actual.prestamo.monto / 100).toFixed(2),
          interes: String(actual.prestamo.interes),
        }
      : valores,
  );
  if (!datos) return { errores, valores };

  const cliente = clienteDatos();
  const { data: existe } = await cliente.models.Cliente.get({ id: datos.clienteId }, { selectionSet: ["id"] });
  if (!existe) return { errores: { clienteId: "El cliente no existe." }, valores };

  const cambios = bloqueado
    ? { id, clienteId: datos.clienteId }
    : {
        id,
        clienteId: datos.clienteId,
        fecha: datos.fecha,
        monto: datos.monto,
        interes: datos.interes,
        cuota: calcularCuota(datos.monto, datos.interes),
      };
  const { errors } = await cliente.models.Prestamo.update(cambios);
  if (errors?.length) return { error: "No se pudo guardar el préstamo.", valores };

  revalidatePath("/prestamos");
  redirect(`/prestamos/${id}`);
}

export async function actualizarCuotasAction(prestamoId: string): Promise<{ error?: string; creadas?: number }> {
  await requerirSesion();
  const r = resultadoNegocio<{ creadas: number }>(await clienteDatos().mutations.actualizarCuotas({ prestamoId }));
  if (!r.ok) return { error: r.error };
  revalidatePath(`/prestamos/${prestamoId}`);
  revalidatePath("/pagos");
  revalidatePath("/cobranza");
  return { creadas: r.datos.creadas };
}

export async function eliminarPrestamoAction(prestamoId: string): Promise<{ error?: string }> {
  await requerirAdmin();
  const r = resultadoNegocio<{ eliminado: boolean }>(await clienteDatos().mutations.eliminarPrestamo({ prestamoId }));
  if (!r.ok) return { error: r.error };
  revalidatePath("/prestamos");
  return {};
}
