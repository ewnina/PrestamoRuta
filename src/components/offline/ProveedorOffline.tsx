"use client";

import { SerwistProvider } from "@serwist/turbopack/react";
import { useEffect, type ReactNode } from "react";
import { iniciarGestorSync } from "@/lib/offline/gestorSync";

export function ProveedorOffline({ email, children }: { email: string | null; children: ReactNode }) {
  useEffect(() => {
    iniciarGestorSync(email);
  }, [email]);

  return (
    <SerwistProvider
      swUrl="/serwist/sw.js"
      disable={process.env.NODE_ENV === "development"}
      // No se precachea la navegación ni se recarga al volver la red: las páginas autenticadas
      // contienen datos de clientes y no deben quedar en la Cache API.
      cacheOnNavigation={false}
      reloadOnOnline={false}
    >
      {children}
    </SerwistProvider>
  );
}
