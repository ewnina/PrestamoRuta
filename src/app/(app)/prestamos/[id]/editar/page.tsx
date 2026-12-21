import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { Card } from "@/components/ui/Card";
import { requerirAdmin } from "@/lib/amplify-data";
import { cargarPrestamo } from "@/lib/cartera";
import { centavosAPesos } from "@/lib/formato";
import { hoyRD } from "@/lib/negocio/hoy";
import { actualizarPrestamoAction } from "../../actions";
import { FormularioPrestamo } from "../../FormularioPrestamo";

export const metadata: Metadata = { title: "Editar préstamo" };

export default async function EditarPrestamoPage({ params }: { params: Promise<{ id: string }> }) {
  await requerirAdmin();
  const { id } = await params;
  const f = await cargarPrestamo(id);
  if (!f) notFound();

  return (
    <>
      <ContentHeader
        titulo="Editar préstamo"
        migas={[
          { etiqueta: "Préstamos", href: "/prestamos" },
          { etiqueta: `#${f.numero ?? "Pendiente"}`, href: `/prestamos/${id}` },
          { etiqueta: "Editar" },
        ]}
      />
      <Card>
        <FormularioPrestamo
          accion={actualizarPrestamoAction.bind(null, id)}
          idOperacion=""
          hoy={hoyRD()}
          bloqueado={f.cuotas.length > 0 || f.pagos.length > 0}
          inicial={{
            clienteId: f.clienteId,
            clienteNombre: f.clienteNombre,
            fecha: f.prestamo.fecha,
            monto: centavosAPesos(f.prestamo.monto),
            interes: String(f.prestamo.interes),
          }}
        />
      </Card>
    </>
  );
}
