import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { renderizarPagare } from "../negocio/pagare";
import { CLIENTE_EJEMPLO, PRESTAMO_EJEMPLO, configConDefectos, crearPagarePdf } from "./crearPagare";
import { PAGINA_OFICIO, aUnidades } from "./pagarePdf";

const textoUnidad = (u: { texto: string }[]) => u.map((t) => t.texto).join("");

describe("aUnidades (tokenizador del PDF)", () => {
  it("no pierde ni parte letras: conserva todo el texto salvo los espacios", () => {
    const original = "Este préstamo es una prueba, sin ninguna sorpresa ni más sustos.";
    const unidades = aUnidades([{ texto: original, negrita: false }]);
    expect(unidades.map(textoUnidad).join(" ")).toBe(original);
  });
  it("pega la puntuación a una negrita vecina", () => {
    const unidades = aUnidades([
      { texto: "Yo, ", negrita: false },
      { texto: "JUAN", negrita: true },
      { texto: ", dominicano", negrita: false },
    ]);
    expect(unidades.map(textoUnidad)).toEqual(["Yo,", "JUAN,", "dominicano"]);
    expect(unidades[1]).toEqual([
      { texto: "JUAN", negrita: true },
      { texto: ",", negrita: false },
    ]);
  });
  it("separa cuando hay espacio entre segmentos", () => {
    const unidades = aUnidades([
      { texto: "uno ", negrita: false },
      { texto: "dos", negrita: true },
      { texto: " tres", negrita: false },
    ]);
    expect(unidades.map(textoUnidad)).toEqual(["uno", "dos", "tres"]);
  });
  it("el texto completo de la plantilla se conserva", () => {
    const parrafos = renderizarPagare(null, { NOMBRE: "Ana", CEDULA: "1", ESTADO_CIVIL: "soltera" });
    for (const p of parrafos) {
      const esperado = p.map((s) => s.texto).join("").replace(/\s+/g, " ").trim();
      expect(aUnidades(p).map(textoUnidad).join(" ")).toBe(esperado.replace(/ +/g, " "));
    }
  });
});

describe("crearPagarePdf", () => {
  const config = configConDefectos({ empresa: "RUTA SRL", ciudad: "Santo Domingo" });

  it("genera un PDF válido en tamaño oficio (8.5 x 13 in)", async () => {
    const bytes = await crearPagarePdf(CLIENTE_EJEMPLO, PRESTAMO_EJEMPLO, config);
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const doc = await PDFDocument.load(bytes);
    const { width, height } = doc.getPage(0).getSize();
    expect([width, height]).toEqual([PAGINA_OFICIO.ancho, PAGINA_OFICIO.alto]);
    expect(PAGINA_OFICIO.ancho / 72).toBe(8.5);
    expect(PAGINA_OFICIO.alto / 72).toBe(13);
  });
  it("embebe la fuente (no depende de fuentes del sistema)", async () => {
    const bytes = await crearPagarePdf(CLIENTE_EJEMPLO, PRESTAMO_EJEMPLO, config);
    const doc = await PDFDocument.load(bytes);
    const archivosDeFuente = doc.context
      .enumerateIndirectObjects()
      .filter(([, obj]) => obj instanceof PDFDict && ["FontFile", "FontFile2", "FontFile3"].some((k) => obj.has(PDFName.of(k))));
    // regular + negrita
    expect(archivosDeFuente.length).toBeGreaterThanOrEqual(2);
  });
  it("con testigos y notario cabe en una página para el texto por defecto", async () => {
    const bytes = await crearPagarePdf(CLIENTE_EJEMPLO, PRESTAMO_EJEMPLO, {
      ...config, pagareTestigos: true, pagareNotario: true,
    });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1);
  });
  it("un texto largo pasa a varias páginas", async () => {
    const largo = Array.from({ length: 20 }, () => "Texto de prueba. ".repeat(40)).join("\n\n");
    const bytes = await crearPagarePdf(CLIENTE_EJEMPLO, PRESTAMO_EJEMPLO, { ...config, pagareTexto: largo });
    expect((await PDFDocument.load(bytes)).getPageCount()).toBeGreaterThan(1);
  });
  it("acepta nombres con tildes y ñ sin fallar", async () => {
    const bytes = await crearPagarePdf({ nombre: "ÑANDÚ PEÑA" }, PRESTAMO_EJEMPLO, config);
    expect(bytes.length).toBeGreaterThan(1000);
  });
});
