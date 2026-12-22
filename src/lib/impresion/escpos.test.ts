import { describe, expect, it } from "vitest";
import { ConstructorEscPos, PERFILES, codificar } from "./escpos";

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const nuevo = (o: Partial<ConstructorParameters<typeof ConstructorEscPos>[0]> = {}) =>
  new ConstructorEscPos({ columnas: 32, paginaCodigos: "cp858", corte: "gs", ...o });

describe("codificar", () => {
  it("ASCII pasa tal cual", () => {
    expect(codificar("Hola 123", "cp858")).toEqual(ascii("Hola 123"));
  });
  it("tildes y ñ en CP858/CP850", () => {
    expect(codificar("áéíóúñÑ¿¡", "cp858")).toEqual([0xa0, 0x82, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0xa8, 0xad]);
    expect(codificar("ÁÉÍÓÚ", "cp850")).toEqual([0xb5, 0x90, 0xd6, 0xe0, 0xe9]);
  });
  it("CP858 agrega el euro; CP850 no", () => {
    expect(codificar("€", "cp858")).toEqual([0xd5]);
    expect(codificar("€", "cp850")).toEqual([0x3f]);
  });
  it("CP437 no tiene Á/Í/Ó/Ú: pierde la tilde en vez de imprimir basura", () => {
    expect(codificar("ÁÍÓÚ", "cp437")).toEqual(ascii("AIOU"));
    expect(codificar("ñ", "cp437")).toEqual([0xa4]);
  });
  it("CP1252 usa el código Latin-1", () => {
    expect(codificar("áñÁ¿", "cp1252")).toEqual([0xe1, 0xf1, 0xc1, 0xbf]);
  });
  it("caracteres no representables pasan a «?»", () => {
    expect(codificar("日", "cp858")).toEqual([0x3f]);
  });
});

describe("ConstructorEscPos: comandos", () => {
  it("inicializar: ESC @ y selección de página de códigos", () => {
    expect(Array.from(nuevo().inicializar().construir().bytes)).toEqual([0x1b, 0x40, 0x1b, 0x74, 19]);
    expect(Array.from(nuevo({ paginaCodigos: "cp850" }).inicializar().construir().bytes)).toEqual([0x1b, 0x40, 0x1b, 0x74, 2]);
  });
  it("alineación, negrita y doble ancho", () => {
    const b = nuevo().alinear("centro").negrita(true).anchoDoble(true).anchoDoble(false).negrita(false).alinear("izq");
    expect(Array.from(b.construir().bytes)).toEqual([
      0x1b, 0x61, 1, 0x1b, 0x45, 1, 0x1b, 0x21, 0x20, 0x1b, 0x21, 0x00, 0x1b, 0x45, 0, 0x1b, 0x61, 0,
    ]);
  });
  it("línea de texto con tildes termina en LF", () => {
    expect(Array.from(nuevo().linea("Año").construir().bytes)).toEqual([0x41, 0xa4, 0x6f, 0x0a]);
  });
  it("separador ocupa exactamente las columnas", () => {
    const { bytes } = nuevo({ columnas: 32 }).separador("=").construir();
    expect(Array.from(bytes)).toEqual([...Array(32).fill(0x3d), 0x0a]);
  });
  it("alimentar usa ESC d n y limita a 30", () => {
    expect(Array.from(nuevo().alimentar(4).construir().bytes)).toEqual([0x1b, 0x64, 4]);
    expect(Array.from(nuevo().alimentar(99).construir().bytes)).toEqual([0x1b, 0x64, 30]);
    expect(Array.from(nuevo().alimentar(0).construir().bytes)).toEqual([]);
  });
  it("corte: GS V B 0, ESC m o ninguno según el perfil", () => {
    expect(Array.from(nuevo({ corte: "gs" }).cortar().construir().bytes)).toEqual([0x1d, 0x56, 0x42, 0x00]);
    expect(Array.from(nuevo({ corte: "esc-m" }).cortar().construir().bytes)).toEqual([0x1b, 0x6d]);
    expect(Array.from(nuevo({ corte: "ninguno" }).cortar().construir().bytes)).toEqual([]);
  });
  it("rechaza columnas fuera de rango", () => {
    expect(() => nuevo({ columnas: 10 })).toThrow(RangeError);
    expect(() => nuevo({ columnas: 81 })).toThrow(RangeError);
  });
});

describe("ConstructorEscPos: maquetación", () => {
  it("dosColumnas alinea derecha dentro del ancho", () => {
    const { texto } = nuevo({ columnas: 32 }).dosColumnas("Monto", "RD$1,000.00").construir();
    expect(texto).toHaveLength(32);
    expect(texto.startsWith("Monto")).toBe(true);
    expect(texto.endsWith("RD$1,000.00")).toBe(true);
  });
  it("dosColumnas baja la parte derecha si no cabe", () => {
    const { texto } = nuevo({ columnas: 20 }).dosColumnas("Saldo de capital:", "RD$100,000.00").construir();
    expect(texto.split("\n")).toHaveLength(2);
    expect(texto.split("\n").every((l) => l.length <= 20)).toBe(true);
  });
  it("ajusta el texto largo por palabras sin pasar del ancho", () => {
    const { texto } = nuevo({ columnas: 20 }).linea("Cliente con un nombre bastante largo para la línea").construir();
    const lineas = texto.split("\n");
    expect(lineas.length).toBeGreaterThan(1);
    expect(lineas.every((l) => l.length <= 20)).toBe(true);
    expect(lineas.join(" ")).toBe("Cliente con un nombre bastante largo para la línea");
  });
  it("parte palabras más largas que el ancho", () => {
    const { texto } = nuevo({ columnas: 16 }).linea("X".repeat(40)).construir();
    expect(texto.split("\n").every((l) => l.length <= 16)).toBe(true);
  });
  it("el doble ancho usa la mitad de columnas", () => {
    const { texto } = nuevo({ columnas: 32 }).anchoDoble(true).separador("-").construir();
    expect(texto.replace(/ /g, "")).toHaveLength(16);
  });
  it("centrado se refleja en el texto plano", () => {
    const { texto } = nuevo({ columnas: 20 }).alinear("centro").linea("HOLA").construir();
    expect(texto).toBe(`${" ".repeat(8)}HOLA`);
  });
});

describe("PERFILES", () => {
  it("columnas por defecto: 32 (58 mm), 48 (80 mm) y 40 (U220)", () => {
    expect(PERFILES.termica58.columnas).toBe(32);
    expect(PERFILES.termica80.columnas).toBe(48);
    expect(PERFILES.epsonU220.columnas).toBe(40);
  });
});
