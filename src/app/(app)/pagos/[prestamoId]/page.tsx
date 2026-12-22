import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { ResumenCard } from "@/components/prestamos/ResumenCard";
import { Card } from "@/components/ui/Card";
import { Celda, Fila, Table } from "@/components/ui/Table";
import { BotonImpresora } from "@/components/impresion/BotonImpresora";
import { BotonRecibo } from "@/components/impresion/BotonRecibo";
import { requerirSesion } from "@/lib/amplify-data";
import { cargarPrestamo } from "@/lib/cartera";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { numeroDeRecibo, type DatosRecibo } from "@/lib/impresion/recibo";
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
  const config = await obtenerConfiguracion();
  const reciboBase = {
    empresa: { nombre: config.empresa, rnc: config.rnc, direccion: config.direccion, telefono: config.telefono },
    monedaSimbolo: config.monedaSimbolo,
    clienteNombre: f.clienteNombre,
    numeroPrestamo: f.numero,
  };
  const reciboDe = (p: (typeof f.pagos)[number]): DatosRecibo => ({
    ...reciboBase,
    numeroRecibo: numeroDeRecibo(p.idOperacion),
    fecha: p.fecha,
    monto: p.monto,
    montoInteres: p.montoInteres,
    montoCapital: p.montoCapital,
    saldoCapitalDespues: p.saldoCapitalDespues,
    interesPendienteDespues: p.interesPendienteDespues,
    nota: p.nota,
  });

  return (
    <>
      <ContentHeader
        titulo={`Pago · ${f.clienteNombre}`}
        migas={[{ etiqueta: "Pagos", href: "/pagos" }, { etiqueta: `Préstamo #${f.numero ?? "Pendiente"}` }]}
      />

      <Card titulo={`Préstamo #${f.numero ?? "Pendiente"}`} acciones={
          <>
            <BotonImpresora />
            <BotonActualizarCuotas prestamoId={f.id} />
          </>
        }>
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
            reciboBase={reciboBase}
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
                <div className="flex justify-end gap-3">
                  <BotonRecibo datos={reciboDe(p)} enlace />
                  {esAdmin && <BotonEliminarPago prestamoId={f.id} pagoId={p.id} />}
                </div>
              </Celda>
            </Fila>
          ))}
        </Table>
      </Card>
    </>
  );
}
