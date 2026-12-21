import type { ButtonHTMLAttributes } from "react";

type Variante = "primary" | "success" | "danger" | "warning" | "secondary" | "outline";

const ESTILOS: Record<Variante, string> = {
  primary: "bg-primary text-white hover:bg-primary-dark",
  success: "bg-success text-white hover:opacity-90",
  danger: "bg-danger text-white hover:opacity-90",
  warning: "bg-warning text-gray-900 hover:opacity-90",
  secondary: "bg-gray-600 text-white hover:bg-gray-700",
  outline: "border border-gray-400 bg-white text-gray-800 hover:bg-gray-100",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
}

export function Button({
  variante = "primary",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex h-8 items-center justify-center gap-1 rounded px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-60 ${ESTILOS[variante]} ${className}`}
      {...props}
    />
  );
}
