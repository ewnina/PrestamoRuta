import { describe, expect, it } from "vitest";
import { resumir } from "@/lib/negocio/resumir";
import { nuevaOperacionPago, esperaBackoff, seleccionarEnvio } from "./outbox";
import { construirCarteraLocal, construirVista } from "./vistaLocal";
import type { OperacionOutbox } from "./tipos";

const prestamo = { fecha: "2025-01-01", monto: 10_000_000, interes: 5, cuota: 500_000 };
const cero = { montoInteres: 0, montoCapital: 0, saldoCapitalDespues: 0, interesPendienteDespues: 0 };

const opPago = (id: string, monto: number, fecha = "2025-03-01", prestamoId = "p1") =>
  nuevaOperacionPago({ prestamoId, fecha, monto, nota: null, reparto: cero }, id, new Date(`${fecha}T12:00:00Z`)) as Extract<OperacionOutbox, { tipo: "registrarPago" }>;

describe("construirVista", () => {
  it("sin pagos pendientes equivale al cálculo del servidor", () => {
    const v = construirVista({ prestamo, cuotas: [], pagos: [], pendientes: [], hoy: "2025-03-01" });
    expect(v.cuotas).toHaveLength(2);
    expect(v.resumen).toMatchObject({ interesPendiente: 1_000_000, saldoCapital: 10_000_000, mesesAtraso: 2, estado: "Atrasado" });
    expect(v.inconsistente).toBe(false);
  });

  it("aplica el pago pendiente encima, con el mismo reparto que haría el servidor", () => {
    const v = construirVista({ prestamo, cuotas: [], pagos: [], pendientes: [opPago("o1", 1_200_000)], hoy: "2025-03-01" });
    expect(v.resumen).toMatchObject({ interesPendiente: 0, saldoCapital: 9_800_000, estado: "Al día" });
    const p = v.pagos[0];
    expect(p).toMatchObject({ pendiente: true, idOperacion: "o1", montoInteres: 1_000_000, montoCapital: 200_000, saldoCapitalDespues: 9_800_000 });
  });

  it("genera las cuotas faltantes al vuelo (sin persistirlas)", () => {
    const v = construirVista({ prestamo, cuotas: [], pagos: [], pendientes: [], hoy: "2025-05-01" });
    expect(v.cuotas.map((c) => c.numero)).toEqual([1, 2, 3, 4]);
  });

  it("combina pagos confirmados y pendientes en orden cronológico", () => {
    const confirmado = { id: "s1", idOperacion: "x", fecha: "2025-02-01", monto: 500_000, nota: null, ...cero };
    const v = construirVista({ prestamo, cuotas: [], pagos: [confirmado], pendientes: [opPago("o1", 500_000)], hoy: "2025-03-01" });
    expect(v.pagos.map((p) => [p.idOperacion, !!p.pendiente])).toEqual([["x", false], ["o1", true]]);
    expect(v.resumen.interesPendiente).toBe(0);
  });

  it("si el pendiente ya no cuadra (otro dispositivo pagó), muestra solo lo confirmado y lo marca inconsistente", () => {
    const grande = { id: "s1", idOperacion: "x", fecha: "2025-03-01", monto: 11_000_000, nota: null, ...cero };
    const v = construirVista({ prestamo, cuotas: [], pagos: [grande], pendientes: [opPago("o1", 500_000)], hoy: "2025-03-01" });
    expect(v.inconsistente).toBe(true);
    expect(v.pagos).toHaveLength(1);
    expect(v.resumen.estado).toBe("Saldado");
  });

  it("descartar una operación pendiente restaura el saldo exacto (nada que reconciliar)", () => {
    const base = { prestamo, cuotas: [], pagos: [], hoy: "2025-03-01" };
    const sin = construirVista({ ...base, pendientes: [] }).resumen;
    const con = construirVista({ ...base, pendientes: [opPago("o1", 700_000)] }).resumen;
    expect(con.interesPendiente).toBe(300_000);
    expect(construirVista({ ...base, pendientes: [] }).resumen).toEqual(sin);
  });

  it("el resumen coincide con resumir() sobre el resultado", () => {
    const v = construirVista({ prestamo, cuotas: [], pagos: [], pendientes: [opPago("o1", 5_500_000, "2025-02-01")], hoy: "2025-03-01" });
    expect(v.resumen).toEqual(resumir(prestamo, v.cuotas, v.pagos));
    // 50% de capital abonado => la cuota 2 es de etapa 2
    expect(v.cuotas.map((c) => c.monto)).toEqual([500_000, 250_000]);
  });
});

describe("construirCarteraLocal", () => {
  it("arma la misma forma que la cartera del servidor, con pendientes por préstamo", () => {
    const cartera = construirCarteraLocal({
      clientes: [{ id: "c1", nombre: "Ana" }],
      prestamos: [{ id: "p1", numero: 7, clienteId: "c1", ...prestamo }],
      cuotas: [], pagos: [], operaciones: [opPago("o1", 1_200_000)], hoy: "2025-03-01",
    });
    expect(cartera).toHaveLength(1);
    expect(cartera[0]).toMatchObject({ numero: 7, clienteNombre: "Ana", pendientes: 1, inconsistente: false });
    expect(cartera[0].resumen.saldoCapital).toBe(9_800_000);
  });
  it("un cliente eliminado se indica sin romper", () => {
    const c = construirCarteraLocal({
      clientes: [], prestamos: [{ id: "p1", clienteId: "zz", ...prestamo }], cuotas: [], pagos: [], operaciones: [], hoy: "2025-02-01",
    });
    expect(c[0].clienteNombre).toBe("(cliente eliminado)");
  });
});

describe("outbox puro", () => {
  it("backoff creciente con tope de 5 minutos", () => {
    expect([0, 1, 2, 3].map(esperaBackoff)).toEqual([2000, 4000, 8000, 16000]);
    expect(esperaBackoff(30)).toBe(5 * 60_000);
  });
  it("seleccionarEnvio: FIFO por préstamo, bloquea tras un conflicto y respeta proximoIntento", () => {
    const a1 = opPago("a1", 1, "2025-03-01", "A");
    const a2 = { ...opPago("a2", 1, "2025-03-02", "A") };
    const b1 = { ...opPago("b1", 1, "2025-03-01", "B"), proximoIntento: 5000 };
    const c1 = { ...opPago("c1", 1, "2025-03-01", "C"), estado: "conflicto" as const };
    const ids = (ops: OperacionOutbox[]) => seleccionarEnvio(ops, 1000).map((o) => o.idOperacion).sort();
    expect(ids([a1, a2, b1, c1])).toEqual(["a1"]);
    expect(seleccionarEnvio([a1, a2, b1], 6000).map((o) => o.idOperacion).sort()).toEqual(["a1", "b1"]);
    expect(ids([{ ...a1, estado: "conflicto" }, a2])).toEqual([]);
  });
});
