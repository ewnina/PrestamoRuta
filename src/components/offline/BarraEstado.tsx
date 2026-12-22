"use client";

import { useSerwist } from "@serwist/turbopack/react";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { leerEstado, leerEstadoServidor, sincronizarAhora, suscribirEstado, type EstadoSync } from "@/lib/offline/gestorSync";

export function etiquetaEstado(e: EstadoSync): { texto: string; color: string } {
  if (e.error === "auth") return { texto: "Sesión caducada", color: "bg-danger text-white" };
  if (!e.enLinea) return { texto: e.pendientes ? `Sin conexión (${e.pendientes} pendientes)` : "Sin conexión", color: "bg-warning text-gray-900" };
  if (e.sincronizando) return { texto: `Sincronizando (${e.pendientes} pendientes)`, color: "bg-info text-white" };
  if (e.error) return { texto: "Error de sincronización", color: "bg-danger text-white" };
  if (e.pendientes) return { texto: `${e.pendientes} pendientes de enviar`, color: "bg-warning text-gray-900" };
  return { texto: "En línea", color: "bg-success text-white" };
}

interface EventoInstalacion extends Event {
  prompt(): Promise<void>;
}

export function BarraEstado() {
  const estado = useSyncExternalStore(suscribirEstado, leerEstado, leerEstadoServidor);
  const { serwist } = useSerwist();
  const [instalacion, setInstalacion] = useState<EventoInstalacion | null>(null);
  const [actualizacion, setActualizacion] = useState(false);

  useEffect(() => {
    const alOfrecer = (e: Event) => {
      e.preventDefault();
      setInstalacion(e as EventoInstalacion);
    };
    const alInstalar = () => setInstalacion(null);
    window.addEventListener("beforeinstallprompt", alOfrecer);
    window.addEventListener("appinstalled", alInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", alOfrecer);
      window.removeEventListener("appinstalled", alInstalar);
    };
  }, []);

  useEffect(() => {
    if (!serwist) return;
    serwist.addEventListener("waiting", () => setActualizacion(true));
    serwist.addEventListener("controlling", () => {
      if (sessionStorage.getItem("lms.actualizando")) {
        sessionStorage.removeItem("lms.actualizando");
        window.location.reload();
      }
    });
  }, [serwist]);

  const { texto, color } = etiquetaEstado(estado);

  return (
    <div className="flex items-center gap-2 text-sm">
      {actualizacion && (
        <button
          type="button"
          onClick={() => {
            sessionStorage.setItem("lms.actualizando", "1");
            serwist?.messageSkipWaiting();
          }}
          className="rounded bg-primary px-2 py-1 text-white hover:bg-primary-dark"
        >
          Actualizar app
        </button>
      )}
      {instalacion && (
        <button
          type="button"
          onClick={async () => {
            await instalacion.prompt();
            setInstalacion(null);
          }}
          className="rounded border border-gray-300 px-2 py-1 hover:bg-gray-100"
        >
          Instalar app
        </button>
      )}
      <Link
        href="/pendientes"
        role="status"
        aria-live="polite"
        className={`rounded px-2 py-1 text-xs font-semibold ${color}`}
        title="Ver pendientes y conflictos"
      >
        {texto}
      </Link>
      {estado.enLinea && !estado.sincronizando && (
        <button
          type="button"
          onClick={() => void sincronizarAhora()}
          aria-label="Sincronizar ahora"
          title="Sincronizar ahora"
          className="rounded border border-gray-300 px-2 py-1 hover:bg-gray-100"
        >
          ⟳
        </button>
      )}
    </div>
  );
}
