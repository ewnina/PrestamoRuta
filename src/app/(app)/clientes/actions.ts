"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clienteDatos, requerirAdmin } from "@/lib/amplify-data";
import { clienteTienePrestamos } from "@/lib/clientes/consultas";
import {
  CAMPOS_CLIENTE,
  clienteSchema,
  construirBusqueda,
} from "@/lib/clientes/validacion";

export interface EstadoFormulario {
  error?: string;
  errores?: Record<string, string>;
  valores?: Record<string, string>;
}

function leerFormulario(formData: FormData) {
  const valores: Record<string, string> = {};
  for (const campo of CAMPOS_CLIENTE) valores[campo] = String(formData.get(campo) ?? "");
  return valores;
}

function validar(valores: Record<string, string>) {
  const r = clienteSchema.safeParse(valores);
  if (r.success) return { datos: r.data };
  const errores: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const campo = String(issue.path[0]);
    if (!errores[campo]) errores[campo] = issue.message;
  }
  return { errores };
}

export async function crearCliente(
  _prev: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  await requerirAdmin();
  const valores = leerFormulario(formData);
  const { datos, errores } = validar(valores);
  if (!datos) return { errores, valores };

  const { errors } = await clienteDatos().models.Cliente.create({
    ...datos,
    busqueda: construirBusqueda(datos.nombre, datos.cedula),
  });
  if (errors?.length) return { error: "No se pudo guardar el cliente. Inténtalo de nuevo.", valores };

  revalidatePath("/clientes");
  redirect("/clientes");
}

export async function actualizarCliente(
  id: string,
  _prev: EstadoFormulario,
  formData: FormData,
): Promise<EstadoFormulario> {
  await requerirAdmin();
  const valores = leerFormulario(formData);
  const { datos, errores } = validar(valores);
  if (!datos) return { errores, valores };

  // Los campos vacíos se envían como null para poder borrar valores existentes.
  const completos = Object.fromEntries(
    CAMPOS_CLIENTE.map((c) => [c, datos[c] ?? null]),
  ) as Record<string, string | null>;

  const { errors } = await clienteDatos().models.Cliente.update({
    id,
    ...completos,
    nombre: datos.nombre,
    busqueda: construirBusqueda(datos.nombre, datos.cedula),
  });
  if (errors?.length) return { error: "No se pudo guardar el cliente. Inténtalo de nuevo.", valores };

  revalidatePath("/clientes");
  redirect("/clientes");
}

export async function eliminarCliente(id: string): Promise<{ error?: string }> {
  await requerirAdmin();
  if (await clienteTienePrestamos(id)) {
    return { error: "No se puede eliminar: el cliente tiene préstamos." };
  }
  const { errors } = await clienteDatos().models.Cliente.delete({ id });
  if (errors?.length) return { error: "No se pudo eliminar el cliente." };
  revalidatePath("/clientes");
  return {};
}
