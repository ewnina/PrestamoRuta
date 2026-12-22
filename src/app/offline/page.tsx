"use client";

import Link from "next/link";
import "@/lib/amplify-client";
import { BarraEstado } from "@/components/offline/BarraEstado";
import { ModoLocal } from "@/components/offline/ModoLocal";
import { ProveedorOffline } from "@/components/offline/ProveedorOffline";
import { ToastProvider } from "@/components/ui/Toast";

/**
 * Pantalla de respaldo sin conexión: estática y precacheada por el service worker. No contiene
 * datos propios; lee lo replicado en IndexedDB (cifrado), así que cobrar e imprimir funciona sin internet.
 * Si no hay datos locales, solo muestra el aviso de que hay que conectarse una vez.
 */
export default function OfflinePage() {
  return (
    <ToastProvider>
      <ProveedorOffline email={null}>
        <main className="mx-auto max-w-5xl p-4">
          <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-medium">LMS · Modo sin conexión</h1>
              <p className="text-sm text-gray-600">Estás trabajando con los datos guardados en este dispositivo.</p>
            </div>
            <div className="flex items-center gap-3">
              <BarraEstado />
              <Link href="/dashboard" className="rounded border border-gray-300 px-3 py-1 text-sm hover:bg-gray-100">Ir al sistema</Link>
            </div>
          </header>
          <ModoLocal />
        </main>
      </ProveedorOffline>
    </ToastProvider>
  );
}
