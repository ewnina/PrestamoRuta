import { formatearFecha, formatearMonto } from "../formato";
import { montoEnLetras, numeroALetras } from "./numeroALetras";

export const VARIABLES_PAGARE = [
  { nombre: "NOMBRE", descripcion: "Nombre del deudor" },
  { nombre: "CEDULA", descripcion: "Cédula del deudor" },
  { nombre: "ESTADO_CIVIL", descripcion: "Estado civil del deudor" },
  { nombre: "DIRECCION", descripcion: "Dirección del deudor" },
  { nombre: "TELEFONO", descripcion: "Teléfono 1 del deudor" },
  { nombre: "TELEFONO2", descripcion: "Teléfono 2 del deudor" },
  { nombre: "DONDE_TRABAJA", descripcion: "Lugar de trabajo del deudor" },
  { nombre: "MONTO_NUMEROS", descripcion: "Monto del préstamo en números (RD$1,000.00)" },
  { nombre: "MONTO_LETRAS", descripcion: "Monto del préstamo en letras" },
  { nombre: "INTERES", descripcion: "Interés mensual (%)" },
  { nombre: "CUOTA_NUMEROS", descripcion: "Interés mensual (cuota) en números" },
  { nombre: "CUOTA_LETRAS", descripcion: "Interés mensual (cuota) en letras" },
  { nombre: "NUMERO_PRESTAMO", descripcion: "Número del préstamo" },
  { nombre: "FECHA", descripcion: "Fecha del préstamo (dd/MM/yyyy)" },
  { nombre: "FECHA_LARGA", descripcion: "Fecha en texto (15 de marzo de 2025)" },
  { nombre: "FECHA_LETRAS", descripcion: "Fecha en letras (quince (15) de marzo de dos mil veinticinco (2025))" },
  { nombre: "DIA", descripcion: "Día del mes de la fecha del préstamo" },
  { nombre: "MES", descripcion: "Mes (nombre) de la fecha del préstamo" },
  { nombre: "ANIO", descripcion: "Año de la fecha del préstamo" },
  { nombre: "CIUDAD", descripcion: "Ciudad de firma y jurisdicción" },
  { nombre: "EMPRESA", descripcion: "Nombre de la empresa (acreedor)" },
  { nombre: "RNC", descripcion: "RNC de la empresa" },
  { nombre: "DIRECCION_EMPRESA", descripcion: "Dirección de la empresa" },
  { nombre: "TELEFONO_EMPRESA", descripcion: "Teléfono de la empresa" },
  { nombre: "REPRESENTANTE", descripcion: "Representante de la empresa" },
  { nombre: "REPRESENTANTE_CEDULA", descripcion: "Cédula del representante" },
  { nombre: "MONEDA_NOMBRE", descripcion: "Nombre de la moneda (PESOS DOMINICANOS)" },
  { nombre: "MONEDA_SIMBOLO", descripcion: "Símbolo de la moneda (RD$)" },
  { nombre: "VEHICULO_TIPO", descripcion: "Tipo de vehículo en garantía" },
  { nombre: "VEHICULO_MARCA", descripcion: "Marca del vehículo" },
  { nombre: "VEHICULO_MODELO", descripcion: "Modelo del vehículo" },
  { nombre: "VEHICULO_COLOR", descripcion: "Color del vehículo" },
  { nombre: "VEHICULO_ANIO", descripcion: "Año del vehículo" },
  { nombre: "VEHICULO_CHASIS", descripcion: "Chasis del vehículo" },
  { nombre: "VEHICULO_PLACA", descripcion: "Placa y registro del vehículo" },
  { nombre: "VEHICULO_MATRICULA", descripcion: "Matrícula del vehículo" },
] as const;

export type VariablePagare = (typeof VARIABLES_PAGARE)[number]["nombre"];

const NOMBRES_VARIABLES: ReadonlySet<string> = new Set(VARIABLES_PAGARE.map((v) => v.nombre));
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const LIMITE_TEXTO_PAGARE = 20_000;
const BLANCO = "________________";

export const PLANTILLA_POR_DEFECTO = `Yo, **{{NOMBRE}}**, dominicano(a), mayor de edad, de estado civil {{ESTADO_CIVIL}}, portador(a) de la cédula de identidad y electoral No. **{{CEDULA}}**, domiciliado(a) y residente en {{DIRECCION}}, quien en lo adelante se denominará **EL DEUDOR**, me reconozco deudor y **PROMETO PAGAR** a **{{EMPRESA}}**, RNC No. {{RNC}}, quien en lo adelante se denominará **EL ACREEDOR**, o a su orden, la suma de **{{MONTO_LETRAS}} ({{MONTO_NUMEROS}})**, recibida a mi entera satisfacción, en calidad de préstamo, en el día de hoy.

**PRIMERO:** Sobre el capital prestado, EL DEUDOR pagará un interés mensual de **{{INTERES}}%**, calculado sobre el capital original, equivalente a la suma de **{{CUOTA_LETRAS}} ({{CUOTA_NUMEROS}})** por cada mes, pagadero en cada aniversario de la fecha de este pagaré, es decir, el día {{DIA}} de cada mes.

**SEGUNDO:** Este préstamo no tiene fecha de vencimiento y permanecerá vigente hasta que EL DEUDOR haya pagado la totalidad del capital y de los intereses generados. Los pagos se aplicarán primero a los intereses pendientes, comenzando por los más antiguos, y el excedente se abonará al capital. Cuando el capital abonado alcance el cincuenta por ciento (50%) del monto original, el interés mensual se reducirá a la mitad hasta la total cancelación de la deuda.

**TERCERO:** En garantía del cumplimiento de esta obligación, EL DEUDOR ofrece el vehículo tipo {{VEHICULO_TIPO}}, marca {{VEHICULO_MARCA}}, modelo {{VEHICULO_MODELO}}, color {{VEHICULO_COLOR}}, año {{VEHICULO_ANIO}}, chasis No. {{VEHICULO_CHASIS}}, placa y registro No. {{VEHICULO_PLACA}}, matrícula No. {{VEHICULO_MATRICULA}}.

**CUARTO:** Para todos los fines y consecuencias legales de este pagaré, las partes hacen elección de domicilio en la ciudad de {{CIUDAD}} y se someten a la jurisdicción de sus tribunales competentes.

Hecho y firmado en la ciudad de {{CIUDAD}}, el {{FECHA_LETRAS}}.`;

export interface ConfigPagare {
  empresa: string;
  rnc?: string | null;
  direccion?: string | null;
  telefono?: string | null;
  ciudad?: string | null;
  representante?: string | null;
  representanteCedula?: string | null;
  monedaSimbolo: string;
  monedaNombre: string;
  pagareTitulo: string;
  pagareTexto?: string | null;
  pagareTestigos: boolean;
  pagareNotario: boolean;
}

export interface ClientePagare {
  nombre: string;
  cedula?: string | null;
  estadoCivil?: string | null;
  telefono1?: string | null;
  telefono2?: string | null;
  direccion?: string | null;
  dondeTrabaja?: string | null;
  vehiculoTipo?: string | null;
  vehiculoMarca?: string | null;
  vehiculoModelo?: string | null;
  vehiculoColor?: string | null;
  vehiculoAnio?: string | null;
  vehiculoChasis?: string | null;
  vehiculoPlaca?: string | null;
  vehiculoMatricula?: string | null;
}

export interface PrestamoPagare {
  numero?: number | null;
  fecha: string;
  /** Centavos. */
  monto: number;
  interes: number;
  /** Centavos. */
  cuota: number;
}

export interface Segmento {
  texto: string;
  negrita: boolean;
}
export type Parrafo = Segmento[];

export const CONFIG_POR_DEFECTO: ConfigPagare = {
  empresa: "",
  monedaSimbolo: "RD$",
  monedaNombre: "PESOS DOMINICANOS",
  pagareTitulo: "PAGARÉ",
  pagareTestigos: false,
  pagareNotario: false,
};

/** Variables usadas en un texto, sin duplicados, en orden de aparición. */
export function extraerVariables(texto: string): string[] {
  const encontradas = new Set<string>();
  for (const m of texto.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)) encontradas.add(m[1]);
  return [...encontradas];
}

/** Variables que no están en VARIABLES_PAGARE (vacío = texto válido). */
export function variablesDesconocidas(texto: string): string[] {
  return extraerVariables(texto).filter((v) => !NOMBRES_VARIABLES.has(v));
}

export function validarTextoPagare(texto: string): string | null {
  if (texto.length > LIMITE_TEXTO_PAGARE) {
    return `El texto no puede exceder ${LIMITE_TEXTO_PAGARE.toLocaleString("en-US")} caracteres.`;
  }
  const desconocidas = variablesDesconocidas(texto);
  if (desconocidas.length > 0) {
    return `Variables desconocidas: ${desconocidas.map((v) => `{{${v}}}`).join(", ")}.`;
  }
  return null;
}

function fechaLetras(iso: string): string {
  const [anio, mes, dia] = iso.split("-").map(Number);
  const diaTexto = dia === 1 ? "primero (1ro)" : `${numeroALetras(dia)} (${dia})`;
  return `${diaTexto} de ${MESES[mes - 1]} de ${numeroALetras(anio)} (${anio})`;
}

export function construirVariables(
  cliente: ClientePagare,
  prestamo: PrestamoPagare,
  config: ConfigPagare,
): Record<VariablePagare, string> {
  const [anio, mes, dia] = prestamo.fecha.split("-").map(Number);
  const v = (x?: string | null) => (x ?? "").trim();
  return {
    NOMBRE: v(cliente.nombre),
    CEDULA: v(cliente.cedula),
    ESTADO_CIVIL: v(cliente.estadoCivil),
    DIRECCION: v(cliente.direccion),
    TELEFONO: v(cliente.telefono1),
    TELEFONO2: v(cliente.telefono2),
    DONDE_TRABAJA: v(cliente.dondeTrabaja),
    MONTO_NUMEROS: formatearMonto(prestamo.monto, config.monedaSimbolo),
    MONTO_LETRAS: montoEnLetras(prestamo.monto, config.monedaNombre),
    INTERES: String(prestamo.interes),
    CUOTA_NUMEROS: formatearMonto(prestamo.cuota, config.monedaSimbolo),
    CUOTA_LETRAS: montoEnLetras(prestamo.cuota, config.monedaNombre),
    NUMERO_PRESTAMO: prestamo.numero == null ? "" : String(prestamo.numero),
    FECHA: formatearFecha(prestamo.fecha),
    FECHA_LARGA: `${dia} de ${MESES[mes - 1]} de ${anio}`,
    FECHA_LETRAS: fechaLetras(prestamo.fecha),
    DIA: String(dia),
    MES: MESES[mes - 1],
    ANIO: String(anio),
    CIUDAD: v(config.ciudad),
    EMPRESA: v(config.empresa),
    RNC: v(config.rnc),
    DIRECCION_EMPRESA: v(config.direccion),
    TELEFONO_EMPRESA: v(config.telefono),
    REPRESENTANTE: v(config.representante),
    REPRESENTANTE_CEDULA: v(config.representanteCedula),
    MONEDA_NOMBRE: v(config.monedaNombre),
    MONEDA_SIMBOLO: v(config.monedaSimbolo),
    VEHICULO_TIPO: v(cliente.vehiculoTipo),
    VEHICULO_MARCA: v(cliente.vehiculoMarca),
    VEHICULO_MODELO: v(cliente.vehiculoModelo),
    VEHICULO_COLOR: v(cliente.vehiculoColor),
    VEHICULO_ANIO: v(cliente.vehiculoAnio),
    VEHICULO_CHASIS: v(cliente.vehiculoChasis),
    VEHICULO_PLACA: v(cliente.vehiculoPlaca),
    VEHICULO_MATRICULA: v(cliente.vehiculoMatricula),
  };
}

function aSegmentos(texto: string): Parrafo {
  const segmentos: Parrafo = [];
  texto.split("**").forEach((trozo, i) => {
    if (trozo) segmentos.push({ texto: trozo, negrita: i % 2 === 1 });
  });
  return segmentos;
}

/**
 * Convierte el texto (null = plantilla por defecto) en párrafos con segmentos en negrita.
 * - Párrafos separados por línea en blanco; los saltos simples dentro de un párrafo son espacios.
 * - Un párrafo cuyas variables resuelven TODAS a vacío se omite (p. ej. la garantía vehicular
 *   si el cliente no tiene vehículo). Si solo algunas están vacías, se deja una línea en blanco
 *   para completar a mano.
 */
const ORDINALES = ["PRIMERO", "SEGUNDO", "TERCERO", "CUARTO", "QUINTO", "SEXTO", "SÉPTIMO", "OCTAVO", "NOVENO", "DÉCIMO"];
const CLAUSULA_ORDINAL = new RegExp(`^\\*\\*(${ORDINALES.join("|")}):\\*\\*`);

export function renderizarPagare(
  texto: string | null | undefined,
  valores: Record<string, string>,
): Parrafo[] {
  const fuente = (texto ?? "").trim() ? (texto as string) : PLANTILLA_POR_DEFECTO;
  const resultado: { parrafo: Parrafo; ordinal: boolean }[] = [];
  let omitidaOrdinal = false;

  for (const bruto of fuente.split(/\r?\n[ \t]*\r?\n/)) {
    const parrafo = bruto.replace(/\s*\r?\n\s*/g, " ").trim();
    if (!parrafo) continue;
    const ordinal = CLAUSULA_ORDINAL.test(parrafo);

    const usadas = extraerVariables(parrafo);
    if (usadas.length > 0 && usadas.every((n) => n in valores && valores[n] === "")) {
      if (ordinal) omitidaOrdinal = true;
      continue;
    }

    const sustituido = parrafo.replace(/\{\{\s*([^{}]*?)\s*\}\}/g, (_, nombre: string) => {
      if (!(nombre in valores)) return `{{${nombre}}}`;
      const valor = valores[nombre].replace(/\*\*/g, "");
      return valor === "" ? BLANCO : valor;
    });
    resultado.push({ parrafo: aSegmentos(sustituido.replace(/ {2,}/g, " ")), ordinal });
  }

  // Si se omitió una cláusula numerada (p. ej. la garantía), las restantes se renumeran sin saltos.
  if (omitidaOrdinal) {
    let n = 0;
    for (const { parrafo, ordinal } of resultado) {
      if (ordinal && n < ORDINALES.length) parrafo[0] = { texto: `${ORDINALES[n++]}:`, negrita: true };
    }
  }
  return resultado.map((r) => r.parrafo);
}
