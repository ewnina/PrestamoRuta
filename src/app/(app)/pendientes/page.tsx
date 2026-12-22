import type { Metadata } from "next";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { ModoLocal } from "@/components/offline/ModoLocal";
import { requerirSesion } from "@/lib/amplify-data";

export const metadata: Metadata = { title: "Pendientes y conflictos" };

export default async function PendientesPage() {
  await requerirSesion();
  return (
    <>
      <ContentHeader titulo="Pendientes y conflictos" migas={[{ etiqueta: "Pendientes" }]} />
      <ModoLocal />
    </>
  );
}
