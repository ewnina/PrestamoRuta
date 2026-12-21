import { z } from "zod";

const CEDULA_REGEX = /^\d{3}-?\d{7}-?\d$/;

export function normalizarCedula(valor: string): string {
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length !== 11) return valor.trim();
  return `${digitos.slice(0, 3)}-${digitos.slice(3, 10)}-${digitos.slice(10)}`;
}

export function normalizarTexto(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function construirBusqueda(nombre: string, cedula?: string | null): string {
  const digitos = (cedula ?? "").replace(/\D/g, "");
  return `${normalizarTexto(nombre)} ${digitos}`.trim();
}

const texto = (max: number, etiqueta: string) =>
  z
    .string()
    .trim()
    .max(max, `${etiqueta} no puede exceder ${max} caracteres.`)
    .optional()
    .transform((v) => (v ? v : undefined));

export const clienteSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, "El nombre es obligatorio.")
    .max(150, "El nombre no puede exceder 150 caracteres."),
  cedula: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || CEDULA_REGEX.test(v), "La cédula debe tener el formato 000-0000000-0.")
    .transform((v) => (v ? normalizarCedula(v) : undefined)),
  estadoCivil: texto(50, "El estado civil"),
  telefono1: texto(30, "El teléfono"),
  telefono2: texto(30, "El teléfono"),
  direccion: texto(300, "La dirección"),
  dondeTrabaja: texto(150, "El lugar de trabajo"),
  proximoA: texto(150, "El campo \"Próximo a\""),
  vehiculoTipo: texto(50, "El tipo de vehículo"),
  vehiculoMarca: texto(50, "La marca"),
  vehiculoModelo: texto(50, "El modelo"),
  vehiculoColor: texto(30, "El color"),
  vehiculoAnio: texto(10, "El año"),
  vehiculoChasis: texto(50, "El chasis"),
  vehiculoPlaca: texto(30, "La placa"),
  vehiculoMatricula: texto(50, "La matrícula"),
  referencia1: texto(150, "La referencia"),
  telefonoRef1: texto(30, "El teléfono de la referencia"),
  referencia2: texto(150, "La referencia"),
  telefonoRef2: texto(30, "El teléfono de la referencia"),
});

export type DatosCliente = z.infer<typeof clienteSchema>;

export const CAMPOS_CLIENTE = Object.keys(clienteSchema.shape) as (keyof DatosCliente)[];
