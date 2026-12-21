import type { Metadata } from "next";
import { ContentHeader } from "@/components/layout/ContentHeader";
import { Card } from "@/components/ui/Card";

export const metadata: Metadata = { title: "Dashboard" };

export default function DashboardPage() {
  return (
    <>
      <ContentHeader titulo="Dashboard" />
      <Card titulo="Bienvenido">
        <p>Los indicadores se habilitarán cuando existan los modelos de datos (fase 8).</p>
      </Card>
    </>
  );
}
