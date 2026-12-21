import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { itemsParaRoles } from "@/components/layout/navegacion";
import { obtenerSesionServidor } from "@/lib/amplify-server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const sesion = await obtenerSesionServidor();
  if (!sesion || sesion.roles.length === 0) redirect("/login");

  return (
    <AppShell email={sesion.email} items={itemsParaRoles(sesion.roles)}>
      {children}
    </AppShell>
  );
}
