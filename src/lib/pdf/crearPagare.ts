import {
  CONFIG_POR_DEFECTO,
  construirVariables,
  renderizarPagare,
  type ClientePagare,
  type ConfigPagare,
  type PrestamoPagare,
} from "../negocio/pagare";
import { generarPagarePdf } from "./pagarePdf";

export const CLIENTE_EJEMPLO: ClientePagare = {
  nombre: "JUAN PÉREZ DE LA ROSA",
  cedula: "001-1234567-8",
  estadoCivil: "casado",
  telefono1: "809-555-0100",
  direccion: "Calle Duarte No. 25, Ensanche Ozama, Santo Domingo Este",
  vehiculoTipo: "Automóvil",
  vehiculoMarca: "Toyota",
  vehiculoModelo: "Corolla",
  vehiculoColor: "Gris",
  vehiculoAnio: "2018",
  vehiculoChasis: "JTDBR32E720012345",
  vehiculoPlaca: "A123456",
  vehiculoMatricula: "7654321",
};

export const PRESTAMO_EJEMPLO: PrestamoPagare = {
  numero: 1,
  fecha: "2025-03-15",
  monto: 10_000_000,
  interes: 5,
  cuota: 500_000,
};

export function configConDefectos(parcial?: Partial<ConfigPagare>): ConfigPagare {
  return { ...CONFIG_POR_DEFECTO, ...parcial };
}

export async function crearPagarePdf(
  cliente: ClientePagare,
  prestamo: PrestamoPagare,
  config: ConfigPagare,
): Promise<Uint8Array> {
  const valores = construirVariables(cliente, prestamo, config);
  const parrafos = renderizarPagare(config.pagareTexto, valores);
  return generarPagarePdf({
    titulo: config.pagareTitulo.trim() || CONFIG_POR_DEFECTO.pagareTitulo,
    parrafos,
    deudor: { nombre: cliente.nombre, cedula: cliente.cedula ?? undefined },
    acreedor: config.empresa
      ? { empresa: config.empresa, representante: config.representante ?? undefined }
      : undefined,
    testigos: config.pagareTestigos,
    notario: config.pagareNotario,
  });
}
