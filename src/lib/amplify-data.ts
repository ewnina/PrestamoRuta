import "server-only";
import { generateServerClientUsingCookies } from "@aws-amplify/adapter-nextjs/data";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Schema } from "../../amplify/data/resource";
import outputs from "../../amplify_outputs.json";
import { obtenerSesionServidor, type SesionUsuario } from "./amplify-server";

export function clienteDatos() {
  return generateServerClientUsingCookies<Schema>({ config: outputs, cookies });
}

/** admin o cajero (Pagos y Cobranza). */
export async function requerirSesion(): Promise<SesionUsuario> {
  const sesion = await obtenerSesionServidor();
  if (!sesion || sesion.roles.length === 0) redirect("/login");
  return sesion;
}

export async function requerirAdmin(): Promise<SesionUsuario> {
  const sesion = await obtenerSesionServidor();
  if (!sesion) redirect("/login");
  if (!sesion.roles.includes("admin")) redirect("/pagos");
  return sesion;
}
