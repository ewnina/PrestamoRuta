"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { actualizarCuotasAction, eliminarPrestamoAction } from "../actions";

export function BotonActualizarCuotas({ prestamoId }: { prestamoId: string }) {
  const [pendiente, iniciar] = useTransition();
  const { mostrar } = useToast();
  const router = useRouter();

  return (
    <Button
      variante="secondary"
      disabled={pendiente}
      onClick={() =>
        iniciar(async () => {
          const r = await actualizarCuotasAction(prestamoId);
          if (r.error) mostrar(r.error, "danger");
          else {
            mostrar(r.creadas ? `Se generaron ${r.creadas} cuota(s).` : "Las cuotas ya estaban al día.", "success");
            router.refresh();
          }
        })
      }
    >
      {pendiente ? "Actualizando…" : "Actualizar cuotas"}
    </Button>
  );
}

export function BotonEliminarPrestamo({ prestamoId }: { prestamoId: string }) {
  const [abierto, setAbierto] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const { mostrar } = useToast();
  const router = useRouter();

  function confirmar() {
    iniciar(async () => {
      const r = await eliminarPrestamoAction(prestamoId);
      setAbierto(false);
      if (r.error) mostrar(r.error, "danger");
      else {
        mostrar("Préstamo eliminado.", "success");
        router.replace("/prestamos");
      }
    });
  }

  return (
    <>
      <Button variante="danger" onClick={() => setAbierto(true)}>
        Eliminar
      </Button>
      <Modal
        abierto={abierto}
        titulo="Eliminar préstamo"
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
        <p>¿Eliminar este préstamo y sus cuotas? Esta acción no se puede deshacer.</p>
      </Modal>
    </>
  );
}
