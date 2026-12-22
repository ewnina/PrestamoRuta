import { describe, expect, it } from "vitest";
import { enviarEnFragmentos } from "./bluetooth";
import { normalizarAjustes, ajustesPorPerfil } from "./ajustes";

const bytes = (n: number) => Uint8Array.from({ length: n }, (_, i) => i % 256);

describe("enviarEnFragmentos", () => {
  it("divide en trozos del tamaño pedido y conserva todos los bytes en orden", async () => {
    const recibidos: Uint8Array[] = [];
    await enviarEnFragmentos(async (t) => void recibidos.push(t), bytes(250), 100, 0);
    expect(recibidos.map((t) => t.length)).toEqual([100, 100, 50]);
    expect(Uint8Array.from(recibidos.flatMap((t) => [...t]))).toEqual(bytes(250));
  });
  it("limita el tamaño a 20–180", async () => {
    const a: number[] = [];
    await enviarEnFragmentos(async (t) => void a.push(t.length), bytes(60), 5, 0);
    expect(a).toEqual([20, 20, 20]);
    const b: number[] = [];
    await enviarEnFragmentos(async (t) => void b.push(t.length), bytes(400), 999, 0);
    expect(b).toEqual([180, 180, 40]);
  });
  it("pausa entre escrituras pero no después de la última", async () => {
    const pausas: number[] = [];
    await enviarEnFragmentos(async () => {}, bytes(250), 100, 30, async (ms) => void pausas.push(ms));
    expect(pausas).toEqual([30, 30]);
  });
  it("no envía nada si no hay datos", async () => {
    let llamadas = 0;
    await enviarEnFragmentos(async () => void llamadas++, new Uint8Array(), 100, 30);
    expect(llamadas).toBe(0);
  });
  it("un fallo de escritura detiene el envío y se propaga", async () => {
    let n = 0;
    await expect(
      enviarEnFragmentos(async () => { if (++n === 2) throw new Error("GATT"); }, bytes(300), 100, 0),
    ).rejects.toThrow("GATT");
    expect(n).toBe(2);
  });
});

describe("normalizarAjustes", () => {
  it("sin datos usa el perfil de 58 mm (32 columnas)", () => {
    expect(normalizarAjustes(null)).toMatchObject({ perfil: "termica58", columnas: 32, paginaCodigos: "cp858", cortarPapel: true });
  });
  it("limita valores fuera de rango", () => {
    const a = normalizarAjustes({ perfil: "termica80", columnas: 500, chunk: 1, lineasFinales: 99, pausaMs: -5 });
    expect(a).toMatchObject({ columnas: 80, chunk: 20, lineasFinales: 30, pausaMs: 0 });
  });
  it("ignora valores inválidos y usa los del perfil", () => {
    const a = normalizarAjustes({ perfil: "nope", paginaCodigos: "utf8", adaptador: "x", columnas: "abc" });
    expect(a).toMatchObject({ perfil: "termica58", adaptador: "ble", paginaCodigos: "cp858", columnas: 32 });
  });
  it("el perfil de la Epson TM-U220 sugiere 40 columnas, CP850 y sin corte", () => {
    expect(ajustesPorPerfil("epsonU220")).toMatchObject({ columnas: 40, paginaCodigos: "cp850", cortarPapel: false });
  });
});
