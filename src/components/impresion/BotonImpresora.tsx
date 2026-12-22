"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { PanelImpresora } from "./PanelImpresora";

/** Acceso rápido a los ajustes de impresora desde Pagos (el cajero no ve Configuración). */
export function BotonImpresora() {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <Button variante="outline" onClick={() => setAbierto(true)}>
        Impresora
      </Button>
      <Modal abierto={abierto} titulo="Impresora de recibos" onCerrar={() => setAbierto(false)}>
        {abierto && <PanelImpresora />}
      </Modal>
    </>
  );
}
