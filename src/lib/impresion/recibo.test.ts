import { describe, expect, it } from "vitest";
import { PERFILES } from "./escpos";
import { construirRecibo, numeroDeRecibo, reciboDePrueba, type DatosRecibo, type OpcionesImpresion } from "./recibo";

const opciones = (o: Partial<OpcionesImpresion> = {}): OpcionesImpresion => ({
  columnas: 32,
  paginaCodigos: "cp858",
  corte: "gs",
  cortarPapel: true,
  lineasFinales: 4,
  ...o,
});

const datos: DatosRecibo = {
  empresa: { nombre: "Ruta SRL", rnc: "1-31-45678-9", direccion: "Calle 1", telefono: "809-555-0100" },
  monedaSimbolo: "RD$",
  numeroRecibo: "R-ABCD1234",
  fecha: "2025-03-15",
  clienteNombre: "Ana Pérez",
  numeroPrestamo: 7,
  monto: 1_200_000,
  montoInteres: 1_000_000,
  montoCapital: 200_000,
  saldoCapitalDespues: 9_800_000,
  interesPendienteDespues: 0,
};

describe("construirRecibo", () => {
  const { texto, bytes } = construirRecibo(datos, opciones());
  const lineas = texto.split("\n");

  it("incluye empresa, RNC, dirección, teléfono, número, fecha, cliente y préstamo", () => {
    for (const esperado of ["RNC: 1-31-45678-9", "Calle 1", "Tel: 809-555-0100", "R-ABCD1234", "15/03/2025", "Ana Pérez", "Préstamo: #7"]) {
      expect(texto).toContain(esperado);
    }
  });
  it("muestra monto, reparto y saldos DESPUÉS del pago", () => {
    expect(texto).toMatch(/MONTO PAGADO\s+RD\$12,000\.00/);
    expect(texto).toMatch(/Aplicado a interés\s+RD\$10,000\.00/);
    expect(texto).toMatch(/Aplicado a capital\s+RD\$2,000\.00/);
    expect(texto).toMatch(/Saldo de capital\s+RD\$98,000\.00/);
    expect(texto).toMatch(/Interés pendiente\s+RD\$0\.00/);
  });
  it("ninguna línea supera las columnas configuradas", () => {
    expect(lineas.every((l) => l.length <= 32)).toBe(true);
  });
  it("no muestra la leyenda de sincronización si el recibo es definitivo", () => {
    expect(texto).not.toContain("PENDIENTE DE SINCRONIZAR");
  });
  it("muestra la leyenda cuando está pendiente de sincronizar", () => {
    const r = construirRecibo({ ...datos, pendienteSincronizar: true }, opciones());
    expect(r.texto).toContain("PENDIENTE DE SINCRONIZAR");
  });
  it("préstamo sin número asignado aún se muestra «Pendiente»", () => {
    expect(construirRecibo({ ...datos, numeroPrestamo: null }, opciones()).texto).toContain("Préstamo: Pendiente");
  });
  it("incluye la nota si existe", () => {
    expect(construirRecibo({ ...datos, nota: "Abono mayo" }, opciones()).texto).toContain("Nota: Abono mayo");
  });
  it("empieza con ESC @ y termina con avance de líneas y corte", () => {
    const a = Array.from(bytes);
    expect(a.slice(0, 5)).toEqual([0x1b, 0x40, 0x1b, 0x74, 19]);
    expect(a.slice(-7)).toEqual([0x1b, 0x64, 4, 0x1d, 0x56, 0x42, 0x00]);
  });
  it("sin cortar papel no emite el comando de corte", () => {
    const a = Array.from(construirRecibo(datos, opciones({ cortarPapel: false })).bytes);
    expect(a.slice(-3)).toEqual([0x1b, 0x64, 4]);
  });
  it("con 0 líneas finales no emite avance", () => {
    const a = Array.from(construirRecibo(datos, opciones({ lineasFinales: 0, cortarPapel: false })).bytes);
    expect(a.slice(-2)).not.toEqual([0x1b, 0x64]);
  });
  it("si la empresa no está configurada no imprime un título vacío", () => {
    const r = construirRecibo({ ...datos, empresa: { nombre: "  " } }, opciones());
    expect(r.texto.split("\n")[0]).toMatch(/^-+$/);
  });
  it("usa la moneda configurada", () => {
    expect(construirRecibo({ ...datos, monedaSimbolo: "US$" }, opciones()).texto).toContain("US$12,000.00");
  });
  it("las tildes salen como bytes CP858 (no UTF-8)", () => {
    expect(Array.from(bytes)).toContain(0x82); // «é» de "Pérez", "Préstamo" e "Interés"
    expect(Array.from(bytes)).not.toContain(0xc3); // prefijo UTF-8 de á/é/í/ó/ú
  });
});

describe("perfiles y anchos", () => {
  it.each(Object.entries(PERFILES))("perfil %s respeta sus columnas", (_n, p) => {
    const { texto } = construirRecibo(datos, opciones({ columnas: p.columnas, corte: p.corte, paginaCodigos: p.paginaCodigos }));
    expect(texto.split("\n").every((l) => l.length <= p.columnas)).toBe(true);
  });
});

describe("reciboDePrueba y numeroDeRecibo", () => {
  it("la prueba contiene tildes y ñ", () => {
    const texto = reciboDePrueba(opciones()).texto.replace(/\n/g, " ");
    expect(texto).toContain("José Peña Núñez");
    expect(texto).toContain("áéíóú ÁÉÍÓÚ ñ Ñ ¿? ¡!");
  });
  it("numeroDeRecibo (de la idOperacion) toma los últimos 8 caracteres alfanuméricos en mayúsculas", () => {
    expect(numeroDeRecibo("a1b2c3d4-e5f6-7890-abcd-ef1234567890")).toBe("R-34567890");
    expect(numeroDeRecibo("abc")).toBe("R-ABC");
  });
});
