import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { ResumenCard } from "@/components/prestamos/ResumenCard";
import { Card } from "@/components/ui/Card";
import { Celda, Fila, Table } from "@/components/ui/Table";
import { requerirSesion } from "@/lib/amplify-data";
import { cargarPrestamo } from "@/lib/cartera";
import { formatearFecha, formatearMonto } from "@/lib/formato";
import { hoyRD } from "@/lib/negocio/hoy";
import { BotonActualizarCuotas } from "../../prestamos/[id]/AccionesPrestamo";
import { BotonEliminarPago } from "./BotonEliminarPago";
import { FormularioPago } from "./FormularioPago";

export const metadata: Metadata = { title: "Registrar pago" };

export default async function PagoPrestamoPage({ params }: { params: Promise<{ prestamoId: string }> }) {
  const sesion = await requerirSesion();
  const { prestamoId } = await params;
  const f = await cargarPrestamo(prestamoId);
  if (!f) notFound();
  const esAdmin = sesion.roles.includes("admin");

  return (
    <>
      <ContentHeader
        titulo={`Pago · ${f.clienteNombre}`}
        migas={[{ etiqueta: "Pagos", href: "/pagos" }, { etiqueta: `Préstamo #${f.numero ?? "Pendiente"}` }]}
      />

      <Card titulo={`Préstamo #${f.numero ?? "Pendiente"}`} acciones={<BotonActualizarCuotas prestamoId={f.id} />}>
        <ResumenCard resumen={f.resumen} />
      </Card>

      {f.resumen.estado !== "Saldado" && (
        <Card titulo="Nuevo pago">
          <FormularioPago
            prestamoId={f.id}
            prestamo={f.prestamo}
            cuotas={f.cuotas}
            pagos={f.pagos.map((p) => ({ id: p.id, fecha: p.fecha, monto: p.monto }))}
            hoy={hoyRD()}
          />
        </Card>
      )}

      <Card titulo="Pagos registrados">
        <Table
          columnas={[
            { clave: "fecha", titulo: "Fecha" },
            { clave: "monto", titulo: "Monto", className: "text-right" },
            { clave: "interes", titulo: "A interés", className: "text-right" },
            { clave: "capital", titulo: "A capital", className: "text-right" },
            { clave: "saldo", titulo: "Saldo capital", className: "text-right" },
            { clave: "nota", titulo: "Nota" },
            { clave: "acc", titulo: "", className: "text-right" },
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
              <Celda className="text-right">
                {esAdmin && <BotonEliminarPago prestamoId={f.id} pagoId={p.id} />}
              </Celda>
            </Fila>
          ))}
        </Table>
      </Card>
    </>
  );
}
