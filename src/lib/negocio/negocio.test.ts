import { describe, expect, it } from "vitest";
import { aplicarPagos, eliminarPago, registrarPago } from "./aplicarPagos";
import { calcularCuota, dividirRedondeando, mitadCuota } from "./dinero";
import { agregarMeses } from "./fechas";
import { generarCuotas } from "./generarCuotas";
import { resumir } from "./resumir";
import { PagoInvalidoError, type CuotaNegocio, type PagoAplicado, type PagoEntrada } from "./tipos";

// RD$100,000.00 al 5% mensual => cuota RD$5,000.00 (etapa 1) / RD$2,500.00 (etapa 2)
const prestamo = { fecha: "2025-01-01", monto: 10_000_000, interes: 5, cuota: 500_000 };

function cuotasHasta(hasta: string, pagos: PagoEntrada[] = [], existentes: CuotaNegocio[] = []) {
  return [...existentes, ...generarCuotas(prestamo, existentes, pagos, hasta)];
}

describe("redondeo", () => {
  it("cuota = round2(monto × interes / 100) con medios hacia arriba", () => {
    expect(calcularCuota(10_000_000, 5)).toBe(500_000);
    // RD$1,000.50 al 2.5% = 25.0125 -> 25.01
    expect(calcularCuota(100_050, 2.5)).toBe(2501);
    // RD$1,000.10 al 2.5% = 25.0025 -> 25.00 ; RD$0.30 al 50% = 0.15 exacto
    expect(calcularCuota(100_010, 2.5)).toBe(2500);
    // medio centavo exacto: RD$0.10 al 5% = 0.005 -> 0.01 (AwayFromZero)
    expect(calcularCuota(10, 5)).toBe(1);
  });
  it("no depende de coma flotante (x.5 exacto)", () => {
    // 1.005 en flotante es 1.00499999...; en enteros debe subir a 1.01
    expect(calcularCuota(10_050, 10)).toBe(1005);
    expect(dividirRedondeando(5, 10)).toBe(1);
    expect(dividirRedondeando(4, 10)).toBe(0);
  });
  it("la mitad de una cuota impar redondea hacia arriba", () => {
    expect(mitadCuota(500_000)).toBe(250_000);
    expect(mitadCuota(2501)).toBe(1251);
  });
});

describe("agregarMeses (comportamiento AddMonths)", () => {
  it("31 ene -> 28 feb en año normal", () => {
    expect(agregarMeses("2025-01-31", 1)).toBe("2025-02-28");
  });
  it("31 ene -> 29 feb en año bisiesto", () => {
    expect(agregarMeses("2024-01-31", 1)).toBe("2024-02-29");
  });
  it("se calcula desde la fecha original, no encadenado", () => {
    expect(agregarMeses("2025-01-31", 2)).toBe("2025-03-31");
    expect(agregarMeses("2025-01-31", 3)).toBe("2025-04-30");
  });
  it("cruza de año", () => {
    expect(agregarMeses("2025-11-15", 3)).toBe("2026-02-15");
    expect(agregarMeses("2025-12-31", 14)).toBe("2027-02-28");
  });
});

describe("generarCuotas", () => {
  it("genera un mes de interés por aniversario hasta la fecha dada (inclusive)", () => {
    const c = cuotasHasta("2025-03-01");
    expect(c.map((x) => x.fechaVencimiento)).toEqual(["2025-02-01", "2025-03-01"]);
    expect(c.every((x) => x.monto === 500_000 && x.pagado === 0)).toBe(true);
  });
  it("no genera la cuota si su aniversario aún no llega", () => {
    expect(cuotasHasta("2025-01-31")).toHaveLength(0);
  });
  it("es idempotente: una segunda llamada no agrega nada", () => {
    const primera = cuotasHasta("2025-06-01");
    expect(generarCuotas(prestamo, primera, [], "2025-06-01")).toEqual([]);
    expect(generarCuotas(prestamo, primera, [], "2025-06-15")).toEqual([]);
  });
  it("solo agrega las faltantes al avanzar la fecha", () => {
    const primera = cuotasHasta("2025-03-01");
    const nuevas = generarCuotas(prestamo, primera, [], "2025-05-01");
    expect(nuevas.map((c) => c.numero)).toEqual([3, 4]);
  });
  it("fin de mes: préstamo del 31 ene genera 28 feb y 31 mar", () => {
    const p = { ...prestamo, fecha: "2025-01-31" };
    const c = generarCuotas(p, [], [], "2025-03-31");
    expect(c.map((x) => x.fechaVencimiento)).toEqual(["2025-02-28", "2025-03-31"]);
  });
  it("pasa de etapa 1 a etapa 2 al abonar >= 50% del capital", () => {
    // 1 feb: interés 5,000 + capital 50,000 (justo 50%)
    const pago: PagoEntrada = { fecha: "2025-02-01", monto: 5_500_000 };
    const c = cuotasHasta("2025-04-01", [pago]);
    expect(c.map((x) => x.monto)).toEqual([500_000, 250_000, 250_000]);
  });
  it("con 49.99% abonado sigue en etapa 1", () => {
    const pago: PagoEntrada = { fecha: "2025-02-01", monto: 500_000 + 4_999_000 };
    const c = cuotasHasta("2025-03-01", [pago]);
    expect(c.map((x) => x.monto)).toEqual([500_000, 500_000]);
  });
  it("no genera más cuotas cuando el capital ya está saldado", () => {
    const pago: PagoEntrada = { fecha: "2025-02-01", monto: 10_500_000 };
    const c = cuotasHasta("2025-06-01", [pago]);
    expect(c).toHaveLength(1);
  });
});

describe("aplicarPagos: reparto", () => {
  it("paga primero el interés de la cuota más antigua y el resto a capital", () => {
    const cuotas = cuotasHasta("2025-03-01");
    const { pagos, cuotas: res } = aplicarPagos(prestamo, cuotas, [
      { fecha: "2025-03-01", monto: 1_200_000 },
    ]);
    expect(pagos[0]).toMatchObject({
      montoInteres: 1_000_000,
      montoCapital: 200_000,
      saldoCapitalDespues: 9_800_000,
      interesPendienteDespues: 0,
    });
    expect(res.map((c) => c.pagado)).toEqual([500_000, 500_000]);
  });
  it("un pago parcial cubre la cuota más antigua primero y no toca capital", () => {
    const cuotas = cuotasHasta("2025-03-01");
    const { pagos, cuotas: res } = aplicarPagos(prestamo, cuotas, [
      { fecha: "2025-03-01", monto: 700_000 },
    ]);
    expect(res.map((c) => c.pagado)).toEqual([500_000, 200_000]);
    expect(pagos[0]).toMatchObject({
      montoInteres: 700_000,
      montoCapital: 0,
      saldoCapitalDespues: 10_000_000,
      interesPendienteDespues: 300_000,
    });
  });
  it("un pago no alcanza cuotas posteriores a su fecha", () => {
    const cuotas = cuotasHasta("2025-04-01");
    const { pagos } = aplicarPagos(prestamo, cuotas, [{ fecha: "2025-02-01", monto: 600_000 }]);
    // solo existía la cuota 1 (5,000): 1,000 va a capital
    expect(pagos[0]).toMatchObject({ montoInteres: 500_000, montoCapital: 100_000 });
    expect(pagos[0].interesPendienteDespues).toBe(0);
  });
  it("ordena cronológicamente sin importar el orden de entrada", () => {
    const cuotas = cuotasHasta("2025-03-01");
    const { pagos } = aplicarPagos(prestamo, cuotas, [
      { fecha: "2025-03-01", monto: 500_000 },
      { fecha: "2025-02-01", monto: 500_000 },
    ]);
    expect(pagos.map((p) => p.fecha)).toEqual(["2025-02-01", "2025-03-01"]);
    expect(pagos[1].interesPendienteDespues).toBe(0);
  });
});

describe("aplicarPagos: rechazos", () => {
  it("rechaza un pago mayor que interés pendiente + saldo de capital", () => {
    const cuotas = cuotasHasta("2025-02-01");
    const exceso = 500_000 + 10_000_000 + 1;
    expect(() => aplicarPagos(prestamo, cuotas, [{ fecha: "2025-02-01", monto: exceso }])).toThrow(
      PagoInvalidoError,
    );
  });
  it("acepta exactamente lo adeudado y deja el préstamo saldado", () => {
    const cuotas = cuotasHasta("2025-02-01");
    const { cuotas: c, pagos } = aplicarPagos(prestamo, cuotas, [
      { fecha: "2025-02-01", monto: 10_500_000 },
    ]);
    expect(resumir(prestamo, c, pagos).estado).toBe("Saldado");
  });
  it("informa cuánto se adeuda en el error", () => {
    const cuotas = cuotasHasta("2025-02-01");
    try {
      aplicarPagos(prestamo, cuotas, [{ fecha: "2025-02-01", monto: 99_999_999 }]);
      expect.unreachable();
    } catch (e) {
      expect((e as PagoInvalidoError).adeudado).toBe(10_500_000);
    }
  });
  it("rechaza montos cero, negativos o con decimales", () => {
    const cuotas = cuotasHasta("2025-02-01");
    for (const monto of [0, -5, 10.5]) {
      expect(() => aplicarPagos(prestamo, cuotas, [{ fecha: "2025-02-01", monto }])).toThrow(
        PagoInvalidoError,
      );
    }
  });
  it("registrarPago rechaza el pago nuevo sin alterar el historial", () => {
    const cuotas = cuotasHasta("2025-02-01");
    const previos: PagoEntrada[] = [{ fecha: "2025-02-01", monto: 500_000 }];
    expect(() =>
      registrarPago(prestamo, cuotas, previos, { fecha: "2025-02-01", monto: 10_000_001 }),
    ).toThrow(PagoInvalidoError);
    expect(previos).toHaveLength(1);
  });
});

describe("eliminación y reproducción de pagos", () => {
  const base = () => cuotasHasta("2025-03-01");
  const pagos: PagoEntrada[] = [
    { fecha: "2025-02-01", monto: 500_000 },
    { fecha: "2025-03-01", monto: 800_000 },
  ];

  it("al eliminar el primer pago recalcula `pagado` y los campos *Despues", () => {
    const { cuotas, pagos: res } = eliminarPago(prestamo, base(), pagos, 0);
    expect(res).toHaveLength(1);
    // sin el pago de 5,000, el de 8,000 cubre la cuota 1 completa y 3,000 de la cuota 2
    expect(cuotas.map((c) => c.pagado)).toEqual([500_000, 300_000]);
    expect(res[0]).toMatchObject({
      montoInteres: 800_000,
      montoCapital: 0,
      saldoCapitalDespues: 10_000_000,
      interesPendienteDespues: 200_000,
    });
  });
  it("eliminar y volver a registrar reproduce el mismo resultado", () => {
    const original = aplicarPagos(prestamo, base(), pagos);
    const sin = eliminarPago(prestamo, base(), pagos, 1);
    const de_nuevo = registrarPago(prestamo, base(), sin.pagos, pagos[1]);
    expect(de_nuevo.pagos).toEqual(original.pagos);
    expect(de_nuevo.cuotas).toEqual(original.cuotas);
  });
  it("no modifica los arreglos de entrada", () => {
    const cuotas = base();
    const copia = structuredClone(cuotas);
    aplicarPagos(prestamo, cuotas, pagos);
    expect(cuotas).toEqual(copia);
  });
});

describe("resumir", () => {
  const sinPagos: PagoAplicado[] = [];

  it("préstamo nuevo sin cuotas: al día, etapa 1", () => {
    expect(resumir(prestamo, [], sinPagos)).toMatchObject({
      saldoCapital: 10_000_000,
      interesPendiente: 0,
      mesesAtraso: 0,
      atrasado: false,
      etapa: 1,
      estado: "Al día",
    });
  });
  it("cuotas pendientes => atrasado, con meses de atraso e interés pendiente", () => {
    const r = resumir(prestamo, cuotasHasta("2025-04-01"), sinPagos);
    expect(r).toMatchObject({ atrasado: true, mesesAtraso: 3, interesPendiente: 1_500_000, estado: "Atrasado" });
  });
  it("al pagar todo el interés vuelve a Al día", () => {
    const cuotas = cuotasHasta("2025-02-01");
    const a = aplicarPagos(prestamo, cuotas, [{ fecha: "2025-02-01", monto: 500_000 }]);
    expect(resumir(prestamo, a.cuotas, a.pagos).estado).toBe("Al día");
  });
  it("etapa 2 exactamente en el 50% del capital", () => {
    const cuotas = cuotasHasta("2025-02-01");
    const a = aplicarPagos(prestamo, cuotas, [{ fecha: "2025-02-01", monto: 5_500_000 }]);
    const r = resumir(prestamo, a.cuotas, a.pagos);
    expect(r).toMatchObject({ capitalAbonado: 5_000_000, saldoCapital: 5_000_000, etapa: 2 });
  });
  it("etapa 1 un centavo antes del 50%", () => {
    const cuotas = cuotasHasta("2025-02-01");
    const a = aplicarPagos(prestamo, cuotas, [{ fecha: "2025-02-01", monto: 5_499_999 }]);
    expect(resumir(prestamo, a.cuotas, a.pagos).etapa).toBe(1);
  });
  it("escenario completo: etapa 1 -> pago grande -> etapa 2 -> saldado", () => {
    let cuotas = cuotasHasta("2025-02-01");
    let aplicados = aplicarPagos(prestamo, cuotas, [{ fecha: "2025-02-01", monto: 5_500_000 }]);
    cuotas = [...aplicados.cuotas, ...generarCuotas(prestamo, aplicados.cuotas, aplicados.pagos, "2025-03-01")];
    expect(cuotas.map((c) => c.monto)).toEqual([500_000, 250_000]);

    const todos = [...aplicados.pagos, { fecha: "2025-03-01", monto: 5_250_000 }];
    aplicados = aplicarPagos(prestamo, cuotas, todos);
    const r = resumir(prestamo, aplicados.cuotas, aplicados.pagos);
    expect(r).toMatchObject({ saldoCapital: 0, interesPendiente: 0, estado: "Saldado", etapa: 2 });
  });
});
