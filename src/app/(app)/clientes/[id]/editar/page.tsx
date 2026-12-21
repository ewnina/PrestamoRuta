import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { Card } from "@/components/ui/Card";
import { requerirAdmin } from "@/lib/amplify-data";
import { obtenerCliente } from "@/lib/clientes/consultas";
import { CAMPOS_CLIENTE } from "@/lib/clientes/validacion";
import { actualizarCliente } from "../../actions";
import { FormularioCliente } from "../../FormularioCliente";

export const metadata: Metadata = { title: "Editar cliente" };

export default async function EditarClientePage({ params }: { params: Promise<{ id: string }> }) {
  await requerirAdmin();
  const { id } = await params;
  const cliente = await obtenerCliente(id);
  if (!cliente) notFound();

  const inicial: Record<string, string> = {};
  for (const campo of CAMPOS_CLIENTE) inicial[campo] = cliente[campo] ?? "";

  return (
    <>
      <ContentHeader
        titulo="Editar cliente"
        migas={[{ etiqueta: "Clientes", href: "/clientes" }, { etiqueta: cliente.nombre }]}
      />
      <Card>
        <FormularioCliente accion={actualizarCliente.bind(null, id)} inicial={inicial} />
      </Card>
    </>
  );
}
