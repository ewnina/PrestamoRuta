import Link from "next/link";

type Color = "info" | "success" | "warning" | "danger";

const ESTILOS: Record<Color, string> = {
  info: "bg-info text-white",
  success: "bg-success text-white",
  warning: "bg-warning text-gray-900",
  danger: "bg-danger text-white",
};

interface SmallBoxProps {
  valor: string;
  etiqueta: string;
  color?: Color;
  href?: string;
}

export function SmallBox({ valor, etiqueta, color = "info", href }: SmallBoxProps) {
  return (
    <div className={`rounded shadow ${ESTILOS[color]}`}>
      <div className="p-4">
        <p className="text-3xl font-bold">{valor}</p>
        <p className="text-sm">{etiqueta}</p>
      </div>
      {href && (
        <Link href={href} className="block rounded-b bg-black/10 py-1 text-center text-sm hover:bg-black/20">
          Más información
        </Link>
      )}
    </div>
  );
}
