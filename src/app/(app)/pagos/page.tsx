import type { Metadata } from "next";
import Link from "next/link";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { EstadoBadge } from "@/components/prestamos/ResumenCard";
import { Card } from "@/components/ui/Card";
import { Paginacion } from "@/components/ui/Paginacion";
import { Celda, Fila, Table } from "@/components/ui/Table";
import { requerirSesion } from "@/lib/amplify-data";
import { cargarCartera, coincideBusqueda } from "@/lib/cartera";
import { formatearMonto } from "@/lib/formato";
import { leerPaginacion, paginar } from "@/lib/paginacion";

export const metadata: Metadata = { title: "Pagos" };

export default async function PagosPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; pagina?: string; tamano?: string }>;
}) {
  await requerirSesion();
  const sp = await searchParams;
  const { pagina, tamano } = leerPaginacion(sp);
  const q = sp.q?.trim() || undefined;

  const cartera = await cargarCartera();
  const filtrada = cartera
    .filter((f) => f.resumen.estado !== "Saldado")
    .filter((f) => (q ? coincideBusqueda(f, q) : true))
    .sort((a, b) => a.clienteNombre.localeCompare(b.clienteNombre, "es"));
  const resultado = paginar(filtrada, pagina, tamano);

  return (
    <>
      <ContentHeader titulo="Pagos" migas={[{ etiqueta: "Pagos" }]} />
      <Card titulo="Buscar préstamo">
        <form method="get" role="search" className="mb-3 flex gap-2">
          <label htmlFor="q" className="sr-only">Buscar por cliente o número de préstamo</label>
          <input id="q" name="q" defaultValue={q} placeholder="Cliente o número de préstamo" className="form-control max-w-sm" />
          <input type="hidden" name="tamano" value={tamano} />
          <button type="submit" className="h-[30px] rounded bg-gray-600 px-3 text-sm text-white hover:bg-gray-700">
            Buscar
          </button>
        </form>

        <Table
          columnas={[
            { clave: "n", titulo: "#" },
            { clave: "cliente", titulo: "Cliente" },
            { clave: "saldo", titulo: "Saldo capital", className: "text-right" },
            { clave: "interes", titulo: "Interés pendiente", className: "text-right" },
            { clave: "estado", titulo: "Estado" },
            { clave: "acc", titulo: "", className: "text-right" },
          ]}
          vacio="No se encontraron préstamos con saldo."
        >
          {resultado.items.map((f) => (
            <Fila key={f.id}>
              <Celda>{f.numero ?? "Pendiente"}</Celda>
              <Celda>{f.clienteNombre}</Celda>
              <Celda className="text-right">{formatearMonto(f.resumen.saldoCapital)}</Celda>
              <Celda className="text-right">{formatearMonto(f.resumen.interesPendiente)}</Celda>
              <Celda><EstadoBadge estado={f.resumen.estado} /></Celda>
              <Celda className="text-right">
                <Link href={`/pagos/${f.id}`} className="text-primary hover:underline">Registrar pago</Link>
              </Celda>
            </Fila>
          ))}
        </Table>

        <Paginacion
          ruta="/pagos"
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
