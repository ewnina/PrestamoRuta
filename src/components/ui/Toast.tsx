"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type Tipo = "success" | "danger" | "info";

interface ToastItem {
  id: number;
  tipo: Tipo;
  mensaje: string;
}

interface ToastApi {
  mostrar: (mensaje: string, tipo?: Tipo) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

const COLORES: Record<Tipo, string> = {
  success: "bg-success",
  danger: "bg-danger",
  info: "bg-info",
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const mostrar = useCallback((mensaje: string, tipo: Tipo = "info") => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, tipo, mensaje }]);
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 5000);
  }, []);

  return (
    <ToastContext value={{ mostrar }}>
      {children}
      <div role="status" aria-live="polite" className="no-print fixed right-4 top-16 z-50 flex flex-col gap-2">
        {items.map((t) => (
          <div key={t.id} className={`rounded px-4 py-2 text-sm text-white shadow-lg ${COLORES[t.tipo]}`}>
            {t.mensaje}
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast debe usarse dentro de ToastProvider");
  return ctx;
}
