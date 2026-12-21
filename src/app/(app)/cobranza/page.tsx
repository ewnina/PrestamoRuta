import type { Metadata } from "next";
import Link from "next/link";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { Card } from "@/components/ui/Card";
import { Paginacion } from "@/components/ui/Paginacion";
import { Celda, Fila, Table } from "@/components/ui/Table";
import { requerirSesion } from "@/lib/amplify-data";
import { cargarCartera, coincideBusqueda } from "@/lib/cartera";
import { formatearMonto } from "@/lib/formato";
import { leerPaginacion, paginar } from "@/lib/paginacion";

export const metadata: Metadata = { title: "Cobranza" };

export default async function CobranzaPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; pagina?: string; tamano?: string }>;
}) {
  await requerirSesion();
  const sp = await searchParams;
  const { pagina, tamano } = leerPaginacion(sp);
  const q = sp.q?.trim() || undefined;

  const cartera = await cargarCartera();
  const atrasados = cartera
    .filter((f) => f.resumen.atrasado)
    .filter((f) => (q ? coincideBusqueda(f, q) : true))
    .sort((a, b) => b.resumen.mesesAtraso - a.resumen.mesesAtraso || b.resumen.interesPendiente - a.resumen.interesPendiente);
  const resultado = paginar(atrasados, pagina, tamano);

  return (
    <>
      <ContentHeader titulo="Cobranza" migas={[{ etiqueta: "Cobranza" }]} />
      <Card titulo="Préstamos atrasados">
        <form method="get" role="search" className="mb-3 flex gap-2">
          <label htmlFor="q" className="sr-only">Buscar por cliente o número</label>
          <input id="q" name="q" defaultValue={q} placeholder="Cliente o número" className="form-control max-w-sm" />
          <input type="hidden" name="tamano" value={tamano} />
          <button type="submit" className="h-[30px] rounded bg-gray-600 px-3 text-sm text-white hover:bg-gray-700">
            Buscar
          </button>
        </form>

        <Table
          columnas={[
            { clave: "n", titulo: "#" },
            { clave: "cliente", titulo: "Cliente" },
            { clave: "meses", titulo: "Meses de atraso", className: "text-right" },
            { clave: "interes", titulo: "Interés pendiente", className: "text-right" },
            { clave: "saldo", titulo: "Saldo capital", className: "text-right" },
            { clave: "acc", titulo: "", className: "text-right" },
          ]}
          vacio="No hay préstamos atrasados."
        >
          {resultado.items.map((f) => (
            <Fila key={f.id}>
              <Celda>{f.numero ?? "Pendiente"}</Celda>
              <Celda>{f.clienteNombre}</Celda>
              <Celda className="text-right">{f.resumen.mesesAtraso}</Celda>
              <Celda className="text-right">{formatearMonto(f.resumen.interesPendiente)}</Celda>
              <Celda className="text-right">{formatearMonto(f.resumen.saldoCapital)}</Celda>
              <Celda className="text-right">
                <Link href={`/pagos/${f.id}`} className="text-primary hover:underline">Registrar pago</Link>
              </Celda>
            </Fila>
          ))}
        </Table>

        <Paginacion
          ruta="/cobranza"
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
