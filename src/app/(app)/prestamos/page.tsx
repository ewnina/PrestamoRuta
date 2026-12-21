import type { Metadata } from "next";
import Link from "next/link";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { EstadoBadge } from "@/components/prestamos/ResumenCard";
import { Card } from "@/components/ui/Card";
import { Paginacion } from "@/components/ui/Paginacion";
import { Celda, Fila, Table } from "@/components/ui/Table";
import { requerirAdmin } from "@/lib/amplify-data";
import { cargarCartera, coincideBusqueda } from "@/lib/cartera";
import { formatearFecha, formatearMonto } from "@/lib/formato";
import { leerPaginacion, paginar } from "@/lib/paginacion";

export const metadata: Metadata = { title: "Préstamos" };

const ESTADOS = ["Al día", "Atrasado", "Saldado"] as const;

export default async function PrestamosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; estado?: string; pagina?: string; tamano?: string }>;
}) {
  await requerirAdmin();
  const sp = await searchParams;
  const { pagina, tamano } = leerPaginacion(sp);
  const q = sp.q?.trim() || undefined;
  const estado = ESTADOS.find((e) => e === sp.estado);

  const cartera = await cargarCartera();
  const filtrada = cartera
    .filter((f) => (q ? coincideBusqueda(f, q) : true))
    .filter((f) => (estado ? f.resumen.estado === estado : true))
    .sort((a, b) => (b.numero ?? Infinity) - (a.numero ?? Infinity));
  const resultado = paginar(filtrada, pagina, tamano);

  return (
    <>
      <ContentHeader titulo="Préstamos" migas={[{ etiqueta: "Préstamos" }]} />
      <Card
        titulo="Listado de préstamos"
        acciones={
          <Link
            href="/prestamos/nuevo"
            className="inline-flex h-8 items-center rounded bg-primary px-3 text-sm font-medium text-white hover:bg-primary-dark"
          >
            Nuevo préstamo
          </Link>
        }
      >
        <form method="get" role="search" className="mb-3 flex flex-wrap gap-2">
          <label htmlFor="q" className="sr-only">
            Buscar por cliente o número
          </label>
          <input id="q" name="q" defaultValue={q} placeholder="Cliente o número" className="form-control max-w-xs" />
          <label htmlFor="estado" className="sr-only">
            Estado
          </label>
          <select id="estado" name="estado" defaultValue={estado ?? ""} className="form-control max-w-40">
            <option value="">Todos los estados</option>
            {ESTADOS.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
          <input type="hidden" name="tamano" value={tamano} />
          <button type="submit" className="h-[30px] rounded bg-gray-600 px-3 text-sm text-white hover:bg-gray-700">
            Filtrar
          </button>
        </form>

        <Table
          columnas={[
            { clave: "numero", titulo: "#" },
            { clave: "cliente", titulo: "Cliente" },
            { clave: "fecha", titulo: "Fecha" },
            { clave: "monto", titulo: "Monto", className: "text-right" },
            { clave: "saldo", titulo: "Saldo capital", className: "text-right" },
            { clave: "estado", titulo: "Estado" },
            { clave: "etapa", titulo: "Etapa" },
            { clave: "acciones", titulo: "", className: "text-right" },
          ]}
          vacio="No se encontraron préstamos."
        >
          {resultado.items.map((f) => (
            <Fila key={f.id}>
              <Celda>{f.numero ?? "Pendiente"}</Celda>
              <Celda>{f.clienteNombre}</Celda>
              <Celda>{formatearFecha(f.prestamo.fecha)}</Celda>
              <Celda className="text-right">{formatearMonto(f.prestamo.monto)}</Celda>
              <Celda className="text-right">{formatearMonto(f.resumen.saldoCapital)}</Celda>
              <Celda>
                <EstadoBadge estado={f.resumen.estado} />
              </Celda>
              <Celda>{f.resumen.etapa}</Celda>
              <Celda className="text-right">
                <Link href={`/prestamos/${f.id}`} className="text-primary hover:underline">
                  Ver
                </Link>
              </Celda>
            </Fila>
          ))}
        </Table>

        <Paginacion
          ruta="/prestamos"
          pagina={resultado.pagina}
          totalPaginas={resultado.totalPaginas}
          tamano={resultado.tamano}
          total={resultado.total}
          filtros={{ q, estado }}
        />
      </Card>
    </>
  );
}
