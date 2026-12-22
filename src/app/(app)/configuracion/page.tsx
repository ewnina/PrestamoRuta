import type { Metadata } from "next";
import { PanelImpresora } from "@/components/impresion/PanelImpresora";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { Card } from "@/components/ui/Card";
import { requerirAdmin } from "@/lib/amplify-data";

export const metadata: Metadata = { title: "Configuración" };

export default async function ConfiguracionPage() {
  await requerirAdmin();
  return (
    <>
      <ContentHeader titulo="Configuración" migas={[{ etiqueta: "Configuración" }]} />
      <Card titulo="Recibo · impresora de este dispositivo">
        <p className="mb-4 text-sm text-gray-600">
          Estos ajustes se guardan solo en este equipo. Las pestañas Empresa, Moneda y Pagaré llegan en la fase 9.
        </p>
        <PanelImpresora />
      </Card>
    </>
  );
}
