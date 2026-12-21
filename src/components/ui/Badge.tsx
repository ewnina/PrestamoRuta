import type { ReactNode } from "react";

type Color = "success" | "danger" | "warning" | "info" | "secondary";

const ESTILOS: Record<Color, string> = {
  success: "bg-success text-white",
  danger: "bg-danger text-white",
  warning: "bg-warning text-gray-900",
  info: "bg-info text-white",
  secondary: "bg-gray-500 text-white",
};

export function Badge({ color = "secondary", children }: { color?: Color; children: ReactNode }) {
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${ESTILOS[color]}`}>
      {children}
    </span>
  );
}
