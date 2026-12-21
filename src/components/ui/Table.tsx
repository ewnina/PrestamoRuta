import type { ReactNode } from "react";

interface TableProps {
  columnas: { clave: string; titulo: string; className?: string }[];
  vacio?: string;
  children: ReactNode;
}

export function Table({ columnas, vacio = "No hay registros.", children }: TableProps) {
  const sinFilas = Array.isArray(children) ? children.length === 0 : !children;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b-2 border-gray-300 text-left">
            {columnas.map((c) => (
              <th key={c.clave} scope="col" className={`px-3 py-2 font-semibold ${c.className ?? ""}`}>
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sinFilas ? (
            <tr>
              <td colSpan={columnas.length} className="px-3 py-6 text-center text-gray-500">
                {vacio}
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Fila({ children }: { children: ReactNode }) {
  return <tr className="border-b border-gray-200 hover:bg-gray-50">{children}</tr>;
}

export function Celda({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-3 py-2 ${className}`}>{children}</td>;
}
