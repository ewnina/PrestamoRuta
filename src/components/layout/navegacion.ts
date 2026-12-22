import type { Rol } from "@/lib/amplify-server";
import { rutaPermitida } from "@/lib/acceso";

export interface ItemNav {
  href: string;
  etiqueta: string;
  icono: string;
}

export const ITEMS_NAV: ItemNav[] = [
  { href: "/dashboard", etiqueta: "Dashboard", icono: "▦" },
  { href: "/clientes", etiqueta: "Clientes", icono: "☺" },
  { href: "/prestamos", etiqueta: "Préstamos", icono: "$" },
  { href: "/pagos", etiqueta: "Pagos", icono: "✓" },
  { href: "/cobranza", etiqueta: "Cobranza", icono: "!" },
  { href: "/pendientes", etiqueta: "Pendientes", icono: "⟳" },
  { href: "/reportes", etiqueta: "Reportes", icono: "≡" },
  { href: "/configuracion", etiqueta: "Configuración", icono: "⚙" },
];

export function itemsParaRoles(roles: Rol[]): ItemNav[] {
  return ITEMS_NAV.filter((i) => rutaPermitida(roles, i.href));
}
