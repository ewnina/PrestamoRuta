import type { ReactNode } from "react";

interface CardProps {
  titulo?: string;
  acciones?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Card({ titulo, acciones, children, className = "" }: CardProps) {
  return (
    <section className={`mb-4 rounded bg-white shadow ${className}`}>
      {(titulo || acciones) && (
        <header className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          {titulo && <h2 className="text-lg font-medium">{titulo}</h2>}
          {acciones && <div className="flex gap-2">{acciones}</div>}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}
