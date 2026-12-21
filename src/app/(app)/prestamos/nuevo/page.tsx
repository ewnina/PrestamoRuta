import type { Metadata } from "next";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { Card } from "@/components/ui/Card";
import { requerirAdmin } from "@/lib/amplify-data";
import { hoyRD } from "@/lib/negocio/hoy";
import { crearPrestamoAction } from "../actions";
import { FormularioPrestamo } from "../FormularioPrestamo";

export const metadata: Metadata = { title: "Nuevo préstamo" };

export default async function NuevoPrestamoPage() {
  await requerirAdmin();
  return (
    <>
      <ContentHeader
        titulo="Nuevo préstamo"
        migas={[{ etiqueta: "Préstamos", href: "/prestamos" }, { etiqueta: "Nuevo" }]}
      />
      <Card>
        <FormularioPrestamo accion={crearPrestamoAction} idOperacion={crypto.randomUUID()} hoy={hoyRD()} />
      </Card>
    </>
  );
}
