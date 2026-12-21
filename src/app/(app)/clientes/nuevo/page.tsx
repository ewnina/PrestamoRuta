import type { Metadata } from "next";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { Card } from "@/components/ui/Card";
import { requerirAdmin } from "@/lib/amplify-data";
import { crearCliente } from "../actions";
import { FormularioCliente } from "../FormularioCliente";

export const metadata: Metadata = { title: "Nuevo cliente" };

export default async function NuevoClientePage() {
  await requerirAdmin();
  return (
    <>
      <ContentHeader
        titulo="Nuevo cliente"
        migas={[{ etiqueta: "Clientes", href: "/clientes" }, { etiqueta: "Nuevo" }]}
      />
      <Card>
        <FormularioCliente accion={crearCliente} />
      </Card>
    </>
  );
}
