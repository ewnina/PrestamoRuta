"use client";

import { Button } from "@/components/ui/Button";
import type { DatosRecibo } from "@/lib/impresion/recibo";
import { useImprimirRecibo } from "./useImpresora";

export function BotonRecibo({
  datos,
  etiqueta = "Reimprimir",
  enlace = false,
}: {
  datos: DatosRecibo;
  etiqueta?: string;
  /** Estilo de texto (para tablas) en vez de botón. */
  enlace?: boolean;
}) {
  const { imprimir, imprimiendo } = useImprimirRecibo();
  const accion = () => void imprimir(datos);

  if (enlace) {
    return (
      <button type="button" onClick={accion} disabled={imprimiendo} className="text-primary hover:underline disabled:opacity-60">
        {imprimiendo ? "Imprimiendo…" : etiqueta}
      </button>
    );
  }
  return (
    <Button variante="outline" onClick={accion} disabled={imprimiendo}>
      {imprimiendo ? "Imprimiendo…" : etiqueta}
    </Button>
  );
}
