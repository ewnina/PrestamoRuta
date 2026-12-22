import type { Rol } from "./amplify-server";

export const RUTAS_CAJERO = ["/pagos", "/cobranza", "/pendientes"];

export function rutaPermitida(roles: Rol[], pathname: string): boolean {
  if (roles.includes("admin")) return true;
  if (roles.includes("cajero")) {
    return RUTAS_CAJERO.some((r) => pathname === r || pathname.startsWith(`${r}/`));
  }
  return false;
}

export function rutaInicial(roles: Rol[]): string {
  return roles.includes("admin") ? "/dashboard" : "/cobranza";
}
