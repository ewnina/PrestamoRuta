import { describe, expect, it } from "vitest";
import { validarPrestamo } from "./validacion";

const base = { clienteId: "c1", fecha: "2025-01-01", monto: "100,000.00", interes: "5" };

describe("validarPrestamo", () => {
  it("convierte monto a centavos e interés a número", () => {
    expect(validarPrestamo(base).datos).toEqual({
      clienteId: "c1", fecha: "2025-01-01", monto: 10_000_000, interes: 5,
    });
  });
  it("acepta interés con decimales y 0", () => {
    expect(validarPrestamo({ ...base, interes: "2.5" }).datos?.interes).toBe(2.5);
    expect(validarPrestamo({ ...base, interes: "0" }).datos?.interes).toBe(0);
  });
  it("rechaza monto cero, inválido o sobre el máximo", () => {
    for (const monto of ["0", "abc", "", "1000000000"]) {
      expect(validarPrestamo({ ...base, monto }).errores?.monto).toBeTruthy();
    }
    expect(validarPrestamo({ ...base, monto: "999,999,999" }).datos).toBeTruthy();
  });
  it("rechaza interés fuera de rango o con más de 2 decimales", () => {
    for (const interes of ["", "-1", "100.01", "2.555", "x"]) {
      expect(validarPrestamo({ ...base, interes }).errores?.interes).toBeTruthy();
    }
  });
  it("exige cliente", () => {
    expect(validarPrestamo({ ...base, clienteId: "" }).errores?.clienteId).toBeTruthy();
  });
});
