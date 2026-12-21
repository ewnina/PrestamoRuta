import { describe, expect, it } from "vitest";
import {
  clienteSchema,
  construirBusqueda,
  normalizarCedula,
  normalizarTexto,
} from "./validacion";

describe("normalizarCedula", () => {
  it("agrega guiones a 11 dígitos", () => {
    expect(normalizarCedula("00112345678")).toBe("001-1234567-8");
  });
  it("conserva el formato ya correcto", () => {
    expect(normalizarCedula("001-1234567-8")).toBe("001-1234567-8");
  });
});

describe("normalizarTexto / construirBusqueda", () => {
  it("ignora tildes y mayúsculas", () => {
    expect(normalizarTexto("  José Peña ")).toBe("jose pena");
  });
  it("incluye solo dígitos de la cédula", () => {
    expect(construirBusqueda("María", "001-1234567-8")).toBe("maria 00112345678");
  });
  it("funciona sin cédula", () => {
    expect(construirBusqueda("Ana", null)).toBe("ana");
  });
});

describe("clienteSchema", () => {
  it("exige nombre", () => {
    const r = clienteSchema.safeParse({ nombre: "  " });
    expect(r.success).toBe(false);
  });
  it("rechaza nombre de más de 150 caracteres", () => {
    expect(clienteSchema.safeParse({ nombre: "a".repeat(151) }).success).toBe(false);
  });
  it("rechaza cédula inválida", () => {
    const r = clienteSchema.safeParse({ nombre: "Ana", cedula: "123" });
    expect(r.success).toBe(false);
  });
  it("acepta y normaliza cédula sin guiones", () => {
    const r = clienteSchema.parse({ nombre: "Ana", cedula: "00112345678" });
    expect(r.cedula).toBe("001-1234567-8");
  });
  it("convierte cadenas vacías en undefined", () => {
    const r = clienteSchema.parse({ nombre: "Ana", telefono1: "" });
    expect(r.telefono1).toBeUndefined();
  });
});
