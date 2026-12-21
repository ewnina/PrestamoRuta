import "server-only";
import { clienteDatos } from "@/lib/amplify-data";
import { paginar, type Paginado } from "@/lib/paginacion";
import { normalizarTexto } from "./validacion";

export interface ClienteFila {
  id: string;
  nombre: string;
  cedula: string | null;
  telefono1: string | null;
  dondeTrabaja: string | null;
}

/*
 * DynamoDB no permite paginar por número de página ni filtrar sin distinguir mayúsculas.
 * Se filtra sobre el campo normalizado `busqueda` y se pagina en memoria sobre una
 * proyección mínima de columnas. Es adecuado para carteras de hasta unos pocos miles de clientes.
 */
export async function listarClientes(params: {
  q?: string;
  pagina: number;
  tamano: number;
}): Promise<Paginado<ClienteFila>> {
  const cliente = clienteDatos();
  const q = normalizarTexto(params.q ?? "");
  const filas: ClienteFila[] = [];
  let nextToken: string | null | undefined;

  do {
    const { data, errors, nextToken: siguiente } = await cliente.models.Cliente.list({
      selectionSet: ["id", "nombre", "cedula", "telefono1", "dondeTrabaja"],
      filter: q ? { busqueda: { contains: q } } : undefined,
      nextToken,
    });
    if (errors?.length) throw new Error("No se pudo consultar la lista de clientes.");
    filas.push(...data);
    nextToken = siguiente;
  } while (nextToken);

  filas.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  return paginar(filas, params.pagina, params.tamano);
}

export interface ClienteOpcion {
  id: string;
  nombre: string;
  cedula: string | null;
}

/** Búsqueda remota para el autocompletado: primeras `max` coincidencias por nombre. */
export async function buscarClientes(q: string, max = 10): Promise<ClienteOpcion[]> {
  const termino = normalizarTexto(q);
  if (termino.length < 2) return [];
  const cliente = clienteDatos();
  const encontrados: ClienteOpcion[] = [];
  let nextToken: string | null | undefined;
  do {
    const r = await cliente.models.Cliente.list({
      selectionSet: ["id", "nombre", "cedula"],
      filter: { busqueda: { contains: termino } },
      nextToken,
    });
    if (r.errors?.length) throw new Error("No se pudo buscar clientes.");
    encontrados.push(...r.data);
    nextToken = r.nextToken;
  } while (nextToken && encontrados.length < max);
  return encontrados
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"))
    .slice(0, max);
}

export async function obtenerCliente(id: string) {
  const { data, errors } = await clienteDatos().models.Cliente.get({ id });
  if (errors?.length) throw new Error("No se pudo consultar el cliente.");
  return data;
}

export async function clienteTienePrestamos(id: string): Promise<boolean> {
  const cliente = clienteDatos();
  const { data, errors } = await cliente.models.Cliente.get({ id });
  if (errors?.length || !data) throw new Error("No se pudo verificar los préstamos del cliente.");
  const { data: prestamos, errors: e2 } = await data.prestamos({ limit: 1 });
  if (e2?.length) throw new Error("No se pudo verificar los préstamos del cliente.");
  return prestamos.length > 0;
}
