import { describe, expect, it } from "vitest";
import { montoEnLetras, numeroALetras } from "./numeroALetras";

describe("numeroALetras", () => {
  const casos: [number, string][] = [
    [0, "cero"],
    [1, "uno"],
    [15, "quince"],
    [16, "dieciséis"],
    [20, "veinte"],
    [21, "veintiuno"],
    [22, "veintidós"],
    [23, "veintitrés"],
    [26, "veintiséis"],
    [30, "treinta"],
    [31, "treinta y uno"],
    [99, "noventa y nueve"],
    [100, "cien"],
    [101, "ciento uno"],
    [115, "ciento quince"],
    [121, "ciento veintiuno"],
    [500, "quinientos"],
    [700, "setecientos"],
    [900, "novecientos"],
    [999, "novecientos noventa y nueve"],
    [1000, "mil"],
    [1001, "mil uno"],
    [2000, "dos mil"],
    [11_000, "once mil"],
    [21_000, "veintiún mil"],
    [31_000, "treinta y un mil"],
    [100_000, "cien mil"],
    [101_000, "ciento un mil"],
    [250_000, "doscientos cincuenta mil"],
    [1_000_000, "un millón"],
    [1_000_001, "un millón uno"],
    [2_500_000, "dos millones quinientos mil"],
    [21_000_000, "veintiún millones"],
    [1_000_000_000, "mil millones"],
    [
      999_999_999,
      "novecientos noventa y nueve millones novecientos noventa y nueve mil novecientos noventa y nueve",
    ],
  ];
  it.each(casos)("%i -> %s", (n, esperado) => {
    expect(numeroALetras(n)).toBe(esperado);
  });

  it("apócope final solo cuando se pide (antes de un sustantivo)", () => {
    expect(numeroALetras(21, true)).toBe("veintiún");
    expect(numeroALetras(1, true)).toBe("un");
    expect(numeroALetras(31, true)).toBe("treinta y un");
    expect(numeroALetras(100, true)).toBe("cien");
  });

  it("rechaza valores inválidos", () => {
    for (const n of [-1, 1.5, 1e12]) expect(() => numeroALetras(n)).toThrow(RangeError);
  });
});

describe("montoEnLetras", () => {
  it("formato dominicano en mayúsculas con centavos /100", () => {
    expect(montoEnLetras(10_000_000)).toBe("CIEN MIL PESOS DOMINICANOS CON 00/100");
    expect(montoEnLetras(2_150_050)).toBe("VEINTIÚN MIL QUINIENTOS PESOS DOMINICANOS CON 50/100");
    expect(montoEnLetras(105)).toBe("UN PESOS DOMINICANOS CON 05/100");
  });
  it("usa el nombre de moneda configurado", () => {
    expect(montoEnLetras(500_000, "DÓLARES")).toBe("CINCO MIL DÓLARES CON 00/100");
  });
});
