import { describe, expect, it } from "vitest";
import { leerPaginacion, paginar } from "./paginacion";

const datos = Array.from({ length: 25 }, (_, i) => i + 1);

describe("paginar", () => {
  it("devuelve la primera página", () => {
    const r = paginar(datos, 1, 10);
    expect(r.items).toHaveLength(10);
    expect(r.totalPaginas).toBe(3);
  });
  it("la última página trae el resto", () => {
    expect(paginar(datos, 3, 10).items).toEqual([21, 22, 23, 24, 25]);
  });
  it("limita la página a la última existente", () => {
    expect(paginar(datos, 99, 10).pagina).toBe(3);
  });
  it("tamano 0 devuelve todo", () => {
    const r = paginar(datos, 2, 0);
    expect(r.items).toHaveLength(25);
    expect(r.totalPaginas).toBe(1);
  });
  it("lista vacía tiene una página", () => {
    expect(paginar([], 1, 10).totalPaginas).toBe(1);
  });
});

describe("leerPaginacion", () => {
  it("usa valores por defecto ante entradas inválidas", () => {
    expect(leerPaginacion({ pagina: "abc", tamano: "7" })).toEqual({ pagina: 1, tamano: 10 });
  });
  it("acepta tamano 0 (todos)", () => {
    expect(leerPaginacion({ tamano: "0" }).tamano).toBe(0);
  });
});
