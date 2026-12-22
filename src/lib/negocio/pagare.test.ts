import { describe, expect, it } from "vitest";
import {
  CONFIG_POR_DEFECTO,
  PLANTILLA_POR_DEFECTO,
  VARIABLES_PAGARE,
  construirVariables,
  extraerVariables,
  renderizarPagare,
  validarTextoPagare,
  variablesDesconocidas,
} from "./pagare";

const config = { ...CONFIG_POR_DEFECTO, empresa: "Prestamos RD SRL", rnc: "1-31-00000-1", ciudad: "Santo Domingo" };
const cliente = {
  nombre: "Ana Pérez", cedula: "001-1234567-8", estadoCivil: "soltera", direccion: "Calle 1, Santo Domingo",
};
const prestamo = { numero: 7, fecha: "2025-03-15", monto: 10_000_000, interes: 5, cuota: 500_000 };

const plano = (p: ReturnType<typeof renderizarPagare>) => p.map((x) => x.map((s) => s.texto).join(""));

describe("variables", () => {
  it("la plantilla por defecto solo usa variables oficiales", () => {
    expect(variablesDesconocidas(PLANTILLA_POR_DEFECTO)).toEqual([]);
  });
  it("detecta variables desconocidas y tolera espacios dentro de las llaves", () => {
    expect(extraerVariables("{{ NOMBRE }} y {{FOO}} y {{NOMBRE}}")).toEqual(["NOMBRE", "FOO"]);
    expect(variablesDesconocidas("{{NOMBRE}} {{FOO}} {{BAR}}")).toEqual(["FOO", "BAR"]);
  });
  it("validarTextoPagare rechaza desconocidas y textos demasiado largos", () => {
    expect(validarTextoPagare("Hola {{NOMBRE}}")).toBeNull();
    expect(validarTextoPagare("Hola {{XYZ}}")).toContain("{{XYZ}}");
    expect(validarTextoPagare("a".repeat(20_001))).toContain("20,000");
  });
  it("construirVariables cubre exactamente la lista oficial", () => {
    const claves = Object.keys(construirVariables(cliente, prestamo, config)).sort();
    expect(claves).toEqual(VARIABLES_PAGARE.map((v) => v.nombre).sort());
  });
});

describe("construirVariables", () => {
  const v = construirVariables(cliente, prestamo, config);
  it("monto en números y letras", () => {
    expect(v.MONTO_NUMEROS).toBe("RD$100,000.00");
    expect(v.MONTO_LETRAS).toBe("CIEN MIL PESOS DOMINICANOS CON 00/100");
    expect(v.CUOTA_LETRAS).toBe("CINCO MIL PESOS DOMINICANOS CON 00/100");
  });
  it("fechas", () => {
    expect(v.FECHA).toBe("15/03/2025");
    expect(v.FECHA_LARGA).toBe("15 de marzo de 2025");
    expect(v.FECHA_LETRAS).toBe("quince (15) de marzo de dos mil veinticinco (2025)");
  });
  it("el día 1 se dice «primero»", () => {
    const p = construirVariables(cliente, { ...prestamo, fecha: "2025-01-01" }, config);
    expect(p.FECHA_LETRAS).toBe("primero (1ro) de enero de dos mil veinticinco (2025)");
  });
});

describe("renderizarPagare", () => {
  const valores = construirVariables(cliente, prestamo, config);

  it("null usa la plantilla por defecto", () => {
    const p = plano(renderizarPagare(null, valores));
    expect(p[0]).toContain("Ana Pérez");
    expect(p[0]).toContain("CIEN MIL PESOS DOMINICANOS CON 00/100 (RD$100,000.00)");
    expect(p.at(-1)).toContain("quince (15) de marzo de dos mil veinticinco (2025)");
  });
  it("separa párrafos por línea en blanco y respeta **negrita**", () => {
    const r = renderizarPagare("Uno **dos** tres\n\nCuatro", valores);
    expect(r).toHaveLength(2);
    expect(r[0]).toEqual([
      { texto: "Uno ", negrita: false },
      { texto: "dos", negrita: true },
      { texto: " tres", negrita: false },
    ]);
  });
  it("un salto simple no crea párrafo nuevo", () => {
    expect(renderizarPagare("linea uno\nlinea dos", valores)).toHaveLength(1);
  });
  it("omite el párrafo de garantía si no hay datos de vehículo y renumera sin saltos", () => {
    const p = plano(renderizarPagare(null, valores));
    expect(p.some((x) => x.includes("ofrece el vehículo"))).toBe(false);
    const ordinales = p.map((x) => /^(PRIMERO|SEGUNDO|TERCERO|CUARTO):/.exec(x)?.[1]).filter(Boolean);
    expect(ordinales).toEqual(["PRIMERO", "SEGUNDO", "TERCERO"]);
  });
  it("no renumera si no se omitió ninguna cláusula", () => {
    const conVehiculo = construirVariables({ ...cliente, vehiculoMarca: "Toyota" }, prestamo, config);
    const ordinales = plano(renderizarPagare(null, conVehiculo))
      .map((x) => /^(PRIMERO|SEGUNDO|TERCERO|CUARTO):/.exec(x)?.[1])
      .filter(Boolean);
    expect(ordinales).toEqual(["PRIMERO", "SEGUNDO", "TERCERO", "CUARTO"]);
  });
  it("respeta una numeración personalizada si no se omite nada", () => {
    const p = plano(renderizarPagare("**PRIMERO:** a\n\n**TERCERO:** b", valores));
    expect(p).toEqual(["PRIMERO: a", "TERCERO: b"]);
  });
  it("incluye la garantía si hay vehículo", () => {
    const conVehiculo = construirVariables(
      { ...cliente, vehiculoMarca: "Toyota", vehiculoChasis: "ABC123" }, prestamo, config,
    );
    const garantia = plano(renderizarPagare(null, conVehiculo)).find((x) => x.includes("TERCERO"))!;
    expect(garantia).toContain("Toyota");
    expect(garantia).toContain("ABC123");
    expect(garantia).toContain("________________"); // campos faltantes quedan en blanco
  });
  it("un valor vacío entre otros datos queda como línea en blanco", () => {
    const r = plano(renderizarPagare("Tel: {{TELEFONO}} Nombre: {{NOMBRE}}", valores));
    expect(r[0]).toBe("Tel: ________________ Nombre: Ana Pérez");
  });
  it("los valores no pueden inyectar negrita", () => {
    const v = { ...valores, NOMBRE: "**Hack**" };
    expect(renderizarPagare("{{NOMBRE}}", v)[0].every((s) => !s.negrita)).toBe(true);
  });
  it("deja intactas las variables desconocidas", () => {
    expect(plano(renderizarPagare("{{NOPE}}", valores))[0]).toBe("{{NOPE}}");
  });
});
