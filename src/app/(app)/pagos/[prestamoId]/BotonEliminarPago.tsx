"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { eliminarPagoAction } from "../actions";

export function BotonEliminarPago({ prestamoId, pagoId }: { prestamoId: string; pagoId: string }) {
  const [abierto, setAbierto] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const { mostrar } = useToast();
  const router = useRouter();

  function confirmar() {
    iniciar(async () => {
      const r = await eliminarPagoAction(prestamoId, pagoId);
      setAbierto(false);
      if (r.error) mostrar(r.error, "danger");
      else {
        mostrar("Pago eliminado y saldos recalculados.", "success");
        router.refresh();
      }
    });
  }

  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className="text-danger hover:underline">
        Eliminar
      </button>
      <Modal
        abierto={abierto}
        titulo="Eliminar pago"
        onCerrar={() => setAbierto(false)}
        pie={
          <>
            <Button variante="outline" onClick={() => setAbierto(false)}>Cancelar</Button>
            <Button variante="danger" disabled={pendiente} onClick={confirmar}>
              {pendiente ? "Eliminando…" : "Eliminar"}
            </Button>
          </>
        }
      >
        <p>Se eliminará el pago y se recalcularán todos los saldos del préstamo.</p>
      </Modal>
    </>
  );
}
