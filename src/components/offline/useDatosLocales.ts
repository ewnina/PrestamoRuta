"use client";

import { useEffect, useState } from "react";
import { obtenerDb, suscribirCambios } from "@/lib/offline/db";
import { DATOS_VACIOS, cargarDatosLocales, type DatosLocales } from "@/lib/offline/leerLocal";
import { hoyRD } from "@/lib/negocio/hoy";

/** Datos replicados en IndexedDB (descifrados) más el outbox; se refresca ante cualquier cambio local. */
export function useDatosLocales(): { datos: DatosLocales; cargando: boolean } {
  const [estado, setEstado] = useState<{ datos: DatosLocales; cargando: boolean }>({ datos: DATOS_VACIOS, cargando: true });

  useEffect(() => {
    let vivo = true;
    const cargar = async () => {
      try {
        const datos = await cargarDatosLocales(obtenerDb(), hoyRD());
        if (vivo) setEstado({ datos, cargando: false });
      } catch {
        if (vivo) setEstado({ datos: DATOS_VACIOS, cargando: false });
      }
    };
    void cargar();
    const baja = suscribirCambios(() => void cargar());
    return () => {
      vivo = false;
      baja();
    };
  }, []);

  return estado;
}
