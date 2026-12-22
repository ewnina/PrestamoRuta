/**
 * Constructor ESC/POS en TypeScript puro (sin DOM): usable offline, en el servidor y en tests.
 * Genera los bytes para la impresora y, en paralelo, una versión en texto plano para la vista previa.
 */

export type PaginaCodigos = "cp437" | "cp850" | "cp858" | "cp1252";
export type ModoCorte = "gs" | "esc-m" | "ninguno";
export type PerfilImpresora = "termica58" | "termica80" | "epsonU220";
export type Alineacion = "izq" | "centro" | "der";

export interface PerfilImpresoraDef {
  nombre: string;
  /** Ancho de papel en mm (para la vista previa por el navegador). */
  papelMm: number;
  columnas: number;
  paginaCodigos: PaginaCodigos;
  corte: ModoCorte;
}

export const PERFILES: Record<PerfilImpresora, PerfilImpresoraDef> = {
  termica58: { nombre: "Térmica 58 mm", papelMm: 58, columnas: 32, paginaCodigos: "cp858", corte: "gs" },
  termica80: { nombre: "Térmica 80 mm", papelMm: 80, columnas: 48, paginaCodigos: "cp858", corte: "gs" },
  // La TM-U220 es de matriz de puntos: sin GS V, 40 columnas. Perfil sin validar en hardware real.
  epsonU220: { nombre: "Epson TM-U220", papelMm: 76, columnas: 40, paginaCodigos: "cp850", corte: "ninguno" },
};

/** Número de página de códigos para `ESC t n` (tabla Epson). Varía por modelo. */
export const CODIGO_ESC_T: Record<PaginaCodigos, number> = {
  cp437: 0,
  cp850: 2,
  cp858: 19,
  cp1252: 16,
};

// Caracteres no ASCII usados en español, por página de códigos.
const COMUN_437_850: Record<string, number> = {
  "ü": 0x81, "é": 0x82, "â": 0x83, "ä": 0x84, "à": 0x85, "ç": 0x87, "ê": 0x88, "ë": 0x89, "è": 0x8a,
  "ï": 0x8b, "î": 0x8c, "ì": 0x8d, "Ä": 0x8e, "É": 0x90, "ô": 0x93, "ö": 0x94, "ò": 0x95, "û": 0x96,
  "ù": 0x97, "Ö": 0x99, "Ü": 0x9a, "£": 0x9c, "á": 0xa0, "í": 0xa1, "ó": 0xa2, "ú": 0xa3, "ñ": 0xa4,
  "Ñ": 0xa5, "ª": 0xa6, "º": 0xa7, "¿": 0xa8, "¡": 0xad, "°": 0xf8, "Ç": 0x80,
};
const TABLA_850: Record<string, number> = {
  ...COMUN_437_850,
  "Á": 0xb5, "Í": 0xd6, "Ó": 0xe0, "Ú": 0xe9, "×": 0x9e,
};
const TABLAS: Record<PaginaCodigos, Record<string, number>> = {
  cp437: { ...COMUN_437_850, "Å": 0x8f },
  cp850: TABLA_850,
  cp858: { ...TABLA_850, "€": 0xd5 },
  cp1252: { "€": 0x80 },
};

/** Convierte un texto Unicode a bytes de la página de códigos; lo no representable pierde la tilde o pasa a «?». */
export function codificar(texto: string, pagina: PaginaCodigos): number[] {
  const tabla = TABLAS[pagina];
  const bytes: number[] = [];
  for (const car of texto) {
    const cp = car.codePointAt(0)!;
    if (cp >= 0x20 && cp < 0x7f) {
      bytes.push(cp);
    } else if (car in tabla) {
      bytes.push(tabla[car]);
    } else if (pagina === "cp1252" && cp >= 0xa0 && cp <= 0xff) {
      bytes.push(cp);
    } else {
      const base = car.normalize("NFD").replace(/[̀-ͯ]/g, "");
      const b = base.codePointAt(0)!;
      bytes.push(base.length === 1 && b >= 0x20 && b < 0x7f ? b : 0x3f);
    }
  }
  return bytes;
}

export interface OpcionesConstructor {
  columnas: number;
  paginaCodigos: PaginaCodigos;
  corte: ModoCorte;
}

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

function dividirEnLineas(texto: string, ancho: number): string[] {
  if (texto === "") return [""];
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of texto.split(/\s+/).filter(Boolean)) {
    let p = palabra;
    while (p.length > ancho) {
      if (actual) {
        lineas.push(actual);
        actual = "";
      }
      lineas.push(p.slice(0, ancho));
      p = p.slice(ancho);
    }
    if (!actual) actual = p;
    else if (actual.length + 1 + p.length <= ancho) actual += ` ${p}`;
    else {
      lineas.push(actual);
      actual = p;
    }
  }
  if (actual) lineas.push(actual);
  return lineas;
}

export class ConstructorEscPos {
  private bytes: number[] = [];
  private plano: string[] = [];
  private alineacion: Alineacion = "izq";
  private doble = false;

  constructor(private readonly opciones: OpcionesConstructor) {
    if (!Number.isInteger(opciones.columnas) || opciones.columnas < 16 || opciones.columnas > 80) {
      throw new RangeError("Las columnas deben estar entre 16 y 80.");
    }
  }

  /** Columnas efectivas: el doble ancho ocupa dos celdas por carácter. */
  private get ancho(): number {
    return this.doble ? Math.floor(this.opciones.columnas / 2) : this.opciones.columnas;
  }

  inicializar(): this {
    this.bytes.push(ESC, 0x40, ESC, 0x74, CODIGO_ESC_T[this.opciones.paginaCodigos]);
    return this;
  }

  alinear(a: Alineacion): this {
    this.alineacion = a;
    this.bytes.push(ESC, 0x61, a === "izq" ? 0 : a === "centro" ? 1 : 2);
    return this;
  }

  negrita(activa: boolean): this {
    this.bytes.push(ESC, 0x45, activa ? 1 : 0);
    return this;
  }

  anchoDoble(activo: boolean): this {
    this.doble = activo;
    this.bytes.push(ESC, 0x21, activo ? 0x20 : 0x00);
    return this;
  }

  /** Escribe una o varias líneas (ajusta el texto al ancho). */
  linea(texto = ""): this {
    for (const l of dividirEnLineas(texto, this.ancho)) this.emitir(l);
    return this;
  }

  separador(caracter = "-"): this {
    this.emitir(caracter.repeat(this.ancho));
    return this;
  }

  /** Texto a la izquierda y a la derecha de una misma línea; si no cabe, baja la parte derecha. */
  dosColumnas(izquierda: string, derecha: string): this {
    const ancho = this.ancho;
    if (izquierda.length + derecha.length + 1 <= ancho) {
      this.emitir(izquierda + " ".repeat(ancho - izquierda.length - derecha.length) + derecha, true);
    } else {
      this.linea(izquierda);
      this.emitir(derecha.padStart(ancho).slice(-ancho), true);
    }
    return this;
  }

  alimentar(lineas: number): this {
    const n = Math.max(0, Math.min(30, Math.trunc(lineas)));
    if (n > 0) {
      this.bytes.push(ESC, 0x64, n);
      for (let i = 0; i < n; i++) this.plano.push("");
    }
    return this;
  }

  cortar(): this {
    if (this.opciones.corte === "gs") this.bytes.push(GS, 0x56, 0x42, 0x00);
    else if (this.opciones.corte === "esc-m") this.bytes.push(ESC, 0x6d);
    return this;
  }

  construir(): { bytes: Uint8Array; texto: string } {
    return { bytes: Uint8Array.from(this.bytes), texto: this.plano.join("\n") };
  }

  /** `crudo`: la línea ya está alineada con espacios (no se vuelve a alinear en el texto plano). */
  private emitir(linea: string, crudo = false): void {
    this.bytes.push(...codificar(linea, this.opciones.paginaCodigos), LF);
    const ancho = this.ancho;
    let visible = linea;
    if (!crudo && this.alineacion === "centro") visible = " ".repeat(Math.max(0, Math.floor((ancho - linea.length) / 2))) + linea;
    if (!crudo && this.alineacion === "der") visible = linea.padStart(ancho);
    this.plano.push(this.doble ? [...visible].map((c) => `${c} `).join("").trimEnd() : visible);
  }
}
