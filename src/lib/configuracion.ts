import "server-only";
import { clienteDatos } from "@/lib/amplify-data";
import { CONFIG_POR_DEFECTO, type ConfigPagare } from "@/lib/negocio/pagare";

/** Configuración de la empresa (registro único). Si aún no existe, se usan los valores por defecto. */
export async function obtenerConfiguracion(): Promise<ConfigPagare> {
  const { data, errors } = await clienteDatos().models.Configuracion.list({ limit: 1 });
  if (errors?.length) throw new Error("No se pudo leer la configuración.");
  const c = data[0];
  if (!c) return CONFIG_POR_DEFECTO;
  return {
    empresa: c.empresa,
    rnc: c.rnc,
    direccion: c.direccion,
    telefono: c.telefono,
    ciudad: c.ciudad,
    representante: c.representante,
    representanteCedula: c.representanteCedula,
    monedaSimbolo: c.monedaSimbolo,
    monedaNombre: c.monedaNombre,
    pagareTitulo: c.pagareTitulo,
    pagareTexto: c.pagareTexto,
    pagareTestigos: c.pagareTestigos,
    pagareNotario: c.pagareNotario,
  };
}
