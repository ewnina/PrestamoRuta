"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { eliminarCliente } from "./actions";

export function BotonEliminarCliente({ id, nombre }: { id: string; nombre: string }) {
  const [abierto, setAbierto] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const { mostrar } = useToast();
  const router = useRouter();

  function confirmar() {
    iniciar(async () => {
      const r = await eliminarCliente(id);
      setAbierto(false);
      if (r.error) mostrar(r.error, "danger");
      else {
        mostrar("Cliente eliminado.", "success");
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
        titulo="Eliminar cliente"
        onCerrar={() => setAbierto(false)}
        pie={
          <>
            <Button variante="outline" onClick={() => setAbierto(false)}>
              Cancelar
            </Button>
            <Button variante="danger" disabled={pendiente} onClick={confirmar}>
              {pendiente ? "Eliminando…" : "Eliminar"}
            </Button>
          </>
        }
      >
        <p>
          ¿Eliminar a <strong>{nombre}</strong>? Esta acción no se puede deshacer.
        </p>
      </Modal>
    </>
  );
}
