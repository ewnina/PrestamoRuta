"use client";

import { useEffect, useRef, type ReactNode } from "react";

interface ModalProps {
  abierto: boolean;
  titulo: string;
  onCerrar: () => void;
  children: ReactNode;
  pie?: ReactNode;
}

export function Modal({ abierto, titulo, onCerrar, children, pie }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (abierto && !dialog.open) dialog.showModal();
    if (!abierto && dialog.open) dialog.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      onClose={onCerrar}
      aria-labelledby="modal-titulo"
      className="m-auto w-full max-w-lg rounded bg-white p-0 shadow-xl backdrop:bg-black/50"
    >
      <header className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
        <h2 id="modal-titulo" className="text-lg font-medium">
          {titulo}
        </h2>
        <button type="button" aria-label="Cerrar" onClick={onCerrar} className="text-2xl leading-none">
          &times;
        </button>
      </header>
      <div className="p-4">{children}</div>
      {pie && <footer className="flex justify-end gap-2 border-t border-gray-200 px-4 py-3">{pie}</footer>}
    </dialog>
  );
}
