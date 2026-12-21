import type { Metadata } from "next";
import Link from "next/link";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { Card } from "@/components/ui/Card";
import { Paginacion } from "@/components/ui/Paginacion";
import { Celda, Fila, Table } from "@/components/ui/Table";
import { requerirAdmin } from "@/lib/amplify-data";
import { listarClientes } from "@/lib/clientes/consultas";
import { leerPaginacion } from "@/lib/paginacion";
import { BotonEliminarCliente } from "./BotonEliminarCliente";

export const metadata: Metadata = { title: "Clientes" };

export default async function ClientesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; pagina?: string; tamano?: string }>;
}) {
  await requerirAdmin();
  const sp = await searchParams;
  const { pagina, tamano } = leerPaginacion(sp);
  const q = sp.q?.trim() || undefined;
  const resultado = await listarClientes({ q, pagina, tamano });

  return (
    <>
      <ContentHeader titulo="Clientes" migas={[{ etiqueta: "Clientes" }]} />
      <Card
        titulo="Listado de clientes"
        acciones={
          <Link
            href="/clientes/nuevo"
            className="inline-flex h-8 items-center rounded bg-primary px-3 text-sm font-medium text-white hover:bg-primary-dark"
          >
            Nuevo cliente
          </Link>
        }
      >
        <form method="get" role="search" className="mb-3 flex gap-2">
          <label htmlFor="q" className="sr-only">
            Buscar por nombre o cédula
          </label>
          <input
            id="q"
            name="q"
            defaultValue={q}
            placeholder="Buscar por nombre o cédula"
            className="form-control max-w-sm"
          />
          <input type="hidden" name="tamano" value={tamano} />
          <button
            type="submit"
            className="h-[30px] rounded bg-gray-600 px-3 text-sm text-white hover:bg-gray-700"
          >
            Buscar
          </button>
        </form>

        <Table
          columnas={[
            { clave: "nombre", titulo: "Nombre" },
            { clave: "cedula", titulo: "Cédula" },
            { clave: "telefono", titulo: "Teléfono" },
            { clave: "trabajo", titulo: "Trabaja en" },
            { clave: "acciones", titulo: "Acciones", className: "text-right" },
          ]}
          vacio="No se encontraron clientes."
        >
          {resultado.items.map((c) => (
            <Fila key={c.id}>
              <Celda>{c.nombre}</Celda>
              <Celda>{c.cedula ?? ""}</Celda>
              <Celda>{c.telefono1 ?? ""}</Celda>
              <Celda>{c.dondeTrabaja ?? ""}</Celda>
              <Celda className="text-right">
                <div className="flex justify-end gap-3">
                  <Link href={`/clientes/${c.id}/editar`} className="text-primary hover:underline">
                    Editar
                  </Link>
                  <BotonEliminarCliente id={c.id} nombre={c.nombre} />
                </div>
              </Celda>
            </Fila>
          ))}
        </Table>

        <Paginacion
          ruta="/clientes"
          pagina={resultado.pagina}
          totalPaginas={resultado.totalPaginas}
          tamano={resultado.tamano}
          total={resultado.total}
          filtros={{ q }}
        />
      </Card>
    </>
  );
}
