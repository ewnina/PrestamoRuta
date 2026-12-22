"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { crearAdapter } from "@/lib/impresion/adapters";
import {
  cargarAjustes,
  guardarAjustes,
  instantaneaAjustes,
  instantaneaAjustesServidor,
  opcionesImpresion,
  suscribirAjustes,
  type AjustesImpresora,
} from "@/lib/impresion/ajustes";
import { impresoraBle, type EstadoBle } from "@/lib/impresion/bluetooth";
import { construirRecibo, reciboDePrueba, type DatosRecibo } from "@/lib/impresion/recibo";
import { useToast } from "@/components/ui/Toast";

export function useEstadoBle(): EstadoBle {
  return useSyncExternalStore(
    (cb) => impresoraBle.suscribir(() => cb()),
    () => impresoraBle.estado,
    () => "desconectada" as const,
  );
}

export function useAjustesImpresora() {
  const ajustes = useSyncExternalStore(suscribirAjustes, instantaneaAjustes, instantaneaAjustesServidor);

  const actualizar = useCallback((parcial: Partial<AjustesImpresora>) => {
    guardarAjustes({ ...instantaneaAjustes(), ...parcial });
  }, []);

  return { ajustes, actualizar };
}

/** Imprime un recibo con el método configurado en este dispositivo. Llamar desde un clic. */
export function useImprimirRecibo() {
  const [imprimiendo, setImprimiendo] = useState(false);
  const { mostrar } = useToast();

  const ejecutar = useCallback(
    async (construir: (a: AjustesImpresora) => ReturnType<typeof construirRecibo>) => {
      const ajustes = cargarAjustes();
      setImprimiendo(true);
      try {
        const adapter = crearAdapter(ajustes);
        await adapter.imprimir(construir(ajustes));
        if (ajustes.adaptador === "ble" && impresoraBle.id && impresoraBle.id !== ajustes.dispositivoId) {
          guardarAjustes({ ...ajustes, dispositivoId: impresoraBle.id, dispositivoNombre: impresoraBle.nombre });
        }
        mostrar("Recibo enviado a la impresora.", "success");
      } catch (e) {
        mostrar(e instanceof Error ? e.message : "No se pudo imprimir el recibo.", "danger");
      } finally {
        setImprimiendo(false);
      }
    },
    [mostrar],
  );

  const imprimir = useCallback(
    (datos: DatosRecibo) => ejecutar((a) => construirRecibo(datos, opcionesImpresion(a))),
    [ejecutar],
  );
  const imprimirPrueba = useCallback(() => ejecutar((a) => reciboDePrueba(opcionesImpresion(a))), [ejecutar]);

  return { imprimir, imprimirPrueba, imprimiendo };
}

/** Reconecta en segundo plano la impresora BLE guardada (si el navegador lo permite). */
export function useReconectarImpresora() {
  useEffect(() => {
    const a = cargarAjustes();
    if (a.adaptador === "ble" && a.dispositivoId && impresoraBle.estado === "desconectada") {
      impresoraBle.reconectarGuardado(a.dispositivoId).catch(() => undefined);
    }
  }, []);
}
