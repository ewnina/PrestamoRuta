import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { ResumenCard } from "@/components/prestamos/ResumenCard";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Celda, Fila, Table } from "@/components/ui/Table";
import { requerirAdmin } from "@/lib/amplify-data";
import { cargarPrestamo } from "@/lib/cartera";
import { formatearFecha, formatearMonto } from "@/lib/formato";
import { BotonActualizarCuotas, BotonEliminarPrestamo } from "./AccionesPrestamo";

export const metadata: Metadata = { title: "Detalle del préstamo" };

const enlaceBoton =
  "inline-flex h-8 items-center rounded px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary";

export default async function PrestamoDetallePage({ params }: { params: Promise<{ id: string }> }) {
  await requerirAdmin();
  const { id } = await params;
  const f = await cargarPrestamo(id);
  if (!f) notFound();

  return (
    <>
      <ContentHeader
        titulo={`Préstamo #${f.numero ?? "Pendiente"}`}
        migas={[{ etiqueta: "Préstamos", href: "/prestamos" }, { etiqueta: `#${f.numero ?? "Pendiente"}` }]}
      />

      <Card
        titulo={f.clienteNombre}
        acciones={
          <>
            <BotonActualizarCuotas prestamoId={f.id} />
            <Link href={`/pagos/${f.id}`} className={`${enlaceBoton} bg-success text-white hover:opacity-90`}>
              Registrar pago
            </Link>
            <a
              href={`/api/pagare?prestamoId=${encodeURIComponent(f.id)}`}
              target="_blank"
              rel="noopener"
              className={`${enlaceBoton} border border-gray-400 bg-white hover:bg-gray-100`}
            >
              Imprimir pagaré
            </a>
            <Link href={`/prestamos/${f.id}/editar`} className={`${enlaceBoton} border border-gray-400 bg-white hover:bg-gray-100`}>
              Editar
            </Link>
            {f.pagos.length === 0 && <BotonEliminarPrestamo prestamoId={f.id} />}
          </>
        }
      >
        <dl className="mb-4 grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
          <div><dt className="text-gray-500">Fecha</dt><dd>{formatearFecha(f.prestamo.fecha)}</dd></div>
          <div><dt className="text-gray-500">Monto</dt><dd>{formatearMonto(f.prestamo.monto)}</dd></div>
          <div><dt className="text-gray-500">Interés mensual</dt><dd>{f.prestamo.interes}%</dd></div>
          <div><dt className="text-gray-500">Cuota (etapa 1)</dt><dd>{formatearMonto(f.prestamo.cuota)}</dd></div>
        </dl>
        <ResumenCard resumen={f.resumen} />
      </Card>

      <Card titulo="Cuotas">
        <Table
          columnas={[
            { clave: "n", titulo: "#" },
            { clave: "venc", titulo: "Vencimiento" },
            { clave: "monto", titulo: "Monto", className: "text-right" },
            { clave: "pagado", titulo: "Pagado", className: "text-right" },
            { clave: "pend", titulo: "Pendiente", className: "text-right" },
          ]}
          vacio="Aún no hay cuotas. Usa «Actualizar cuotas»."
        >
          {f.cuotas.map((c) => (
            <Fila key={c.numero}>
              <Celda>{c.numero}</Celda>
              <Celda>{formatearFecha(c.fechaVencimiento)}</Celda>
              <Celda className="text-right">{formatearMonto(c.monto)}</Celda>
              <Celda className="text-right">{formatearMonto(c.pagado)}</Celda>
              <Celda className="text-right">
                {c.monto - c.pagado > 0 ? (
                  <Badge color="danger">{formatearMonto(c.monto - c.pagado)}</Badge>
                ) : (
                  formatearMonto(0)
                )}
              </Celda>
            </Fila>
          ))}
        </Table>
      </Card>

      <Card titulo="Pagos">
        <Table
          columnas={[
            { clave: "fecha", titulo: "Fecha" },
            { clave: "monto", titulo: "Monto", className: "text-right" },
            { clave: "interes", titulo: "A interés", className: "text-right" },
            { clave: "capital", titulo: "A capital", className: "text-right" },
            { clave: "saldo", titulo: "Saldo capital", className: "text-right" },
            { clave: "nota", titulo: "Nota" },
          ]}
          vacio="Sin pagos registrados."
        >
          {f.pagos.map((p) => (
            <Fila key={p.id}>
              <Celda>{formatearFecha(p.fecha)}</Celda>
              <Celda className="text-right">{formatearMonto(p.monto)}</Celda>
              <Celda className="text-right">{formatearMonto(p.montoInteres)}</Celda>
              <Celda className="text-right">{formatearMonto(p.montoCapital)}</Celda>
              <Celda className="text-right">{formatearMonto(p.saldoCapitalDespues)}</Celda>
              <Celda>{p.nota ?? ""}</Celda>
            </Fila>
          ))}
        </Table>
      </Card>
    </>
  );
}
