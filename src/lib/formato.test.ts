import { describe, expect, it } from "vitest";
import { centavosAPesos, formatearFecha, formatearMonto, pesosACentavos } from "./formato";

describe("formatearMonto", () => {
  it("usa separador de miles y 2 decimales", () => {
    expect(formatearMonto(100050)).toBe("RD$1,000.50");
    expect(formatearMonto(0)).toBe("RD$0.00");
    expect(formatearMonto(5)).toBe("RD$0.05");
    expect(formatearMonto(99_999_999_900)).toBe("RD$999,999,999.00");
  });
  it("soporta negativos y otro símbolo", () => {
    expect(formatearMonto(-250, "US$")).toBe("-US$2.50");
  });
});

describe("pesosACentavos", () => {
  it("convierte sin pasar por coma flotante", () => {
    expect(pesosACentavos("1,000.50")).toBe(100050);
    expect(pesosACentavos("0.1")).toBe(10);
    expect(pesosACentavos("1.005")).toBeNull();
    expect(pesosACentavos("19.99")).toBe(1999);
  });
  it("rechaza entradas inválidas", () => {
    for (const x of ["", "abc", "-5", "1.2.3", "1,0.0.0"]) expect(pesosACentavos(x)).toBeNull();
  });
});

describe("fechas y ida/vuelta", () => {
  it("dd/MM/yyyy", () => {
    expect(formatearFecha("2025-02-28")).toBe("28/02/2025");
  });
  it("centavosAPesos es inverso de pesosACentavos", () => {
    expect(pesosACentavos(centavosAPesos(100005))).toBe(100005);
  });
});
