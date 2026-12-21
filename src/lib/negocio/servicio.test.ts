import { describe, expect, it } from "vitest";
import {
  actualizarCuotas,
  crearPrestamoServicio,
  eliminarPagoServicio,
  eliminarPrestamoServicio,
  registrarPagoServicio,
  sincronizarEstado,
  type CuotaDB,
  type PagoDB,
  type PrestamoDB,
  type Repositorio,
} from "./servicio";
import { resumir } from "./resumir";
import { PagoInvalidoError } from "./tipos";

function repoEnMemoria(clientes: string[] = ["c1"]) {
  let seq = 0;
  let numero = 0;
  const prestamos = new Map<string, PrestamoDB & { idOperacion?: string }>();
  const cuotas = new Map<string, CuotaDB & { prestamoId: string }>();
  const pagos = new Map<string, PagoDB>();
  const id = () => `id${++seq}`;

  const repo: Repositorio = {
    clienteExiste: async (c) => clientes.includes(c),
    obtenerPrestamo: async (i) => prestamos.get(i) ?? null,
    buscarPrestamoPorOperacion: async (op) => [...prestamos.values()].find((p) => p.idOperacion === op) ?? null,
    crearPrestamo: async (d) => {
      const p = { ...d, id: id() };
      prestamos.set(p.id, p);
      return p;
    },
    eliminarPrestamo: async (i) => void prestamos.delete(i),
    siguienteNumeroPrestamo: async () => ++numero,
    listarCuotas: async (pid) =>
      [...cuotas.values()].filter((c) => c.prestamoId === pid).map((c) => ({ ...c })),
    crearCuotas: async (pid, nuevas) => {
      for (const c of nuevas) {
        const i = id();
        cuotas.set(i, { ...c, id: i, prestamoId: pid });
      }
    },
    actualizarCuota: async (i, pagado) => void (cuotas.get(i)!.pagado = pagado),
    eliminarCuota: async (i) => void cuotas.delete(i),
    listarPagos: async (pid) => [...pagos.values()].filter((p) => p.prestamoId === pid).map((p) => ({ ...p })),
    obtenerPago: async (i) => pagos.get(i) ?? null,
    buscarPagoPorOperacion: async (op) => [...pagos.values()].find((p) => p.idOperacion === op) ?? null,
    crearPago: async (d) => {
      const p = { ...d, id: id() };
      pagos.set(p.id, p);
      return p;
    },
    actualizarPago: async (i, r) => void Object.assign(pagos.get(i)!, r),
    eliminarPago: async (i) => void pagos.delete(i),
  };
  return { repo, prestamos, cuotas, pagos };
}

async function prestamoBase(repo: Repositorio) {
  const r = await crearPrestamoServicio(repo, {
    clienteId: "c1",
    fecha: "2025-01-01",
    monto: 10_000_000,
    interes: 5,
    idOperacion: "op-prestamo",
  });
  return r.prestamoId;
}

describe("crearPrestamoServicio", () => {
  it("calcula la cuota y asigna número secuencial", async () => {
    const { repo, prestamos } = repoEnMemoria();
    const a = await prestamoBase(repo);
    const b = await crearPrestamoServicio(repo, {
      clienteId: "c1", fecha: "2025-02-01", monto: 100_050, interes: 2.5, idOperacion: "op2",
    });
    expect(prestamos.get(a)).toMatchObject({ numero: 1, cuota: 500_000 });
    expect(b.numero).toBe(2);
    expect(prestamos.get(b.prestamoId)!.cuota).toBe(2501);
  });
  it("es idempotente por idOperacion (no consume otro número)", async () => {
    const { repo, prestamos } = repoEnMemoria();
    await prestamoBase(repo);
    const otra = await prestamoBase(repo);
    expect(prestamos.size).toBe(1);
    expect(prestamos.get(otra)!.numero).toBe(1);
  });
  it("valida cliente, monto e interés", async () => {
    const { repo } = repoEnMemoria();
    const base = { clienteId: "c1", fecha: "2025-01-01", monto: 1000, interes: 5, idOperacion: "x" };
    await expect(crearPrestamoServicio(repo, { ...base, clienteId: "no" })).rejects.toThrow("cliente");
    await expect(crearPrestamoServicio(repo, { ...base, monto: 0 })).rejects.toThrow("monto");
    await expect(crearPrestamoServicio(repo, { ...base, monto: 100_000_000_000 })).rejects.toThrow("monto");
    await expect(crearPrestamoServicio(repo, { ...base, interes: 101 })).rejects.toThrow("interés");
    await expect(crearPrestamoServicio(repo, { ...base, interes: 2.555 })).rejects.toThrow("interés");
  });
});

describe("actualizarCuotas", () => {
  it("es idempotente", async () => {
    const { repo, cuotas } = repoEnMemoria();
    const id = await prestamoBase(repo);
    expect((await actualizarCuotas(repo, id, "2025-04-01")).creadas).toBe(3);
    expect((await actualizarCuotas(repo, id, "2025-04-01")).creadas).toBe(0);
    expect(cuotas.size).toBe(3);
  });
});

describe("registrarPagoServicio", () => {
  const pago = (id: string, op: string, monto: number, fecha = "2025-03-01") => ({
    prestamoId: id, fecha, monto, idOperacion: op,
  });

  it("actualiza las cuotas antes de repartir y guarda los saldos del momento", async () => {
    const { repo, pagos } = repoEnMemoria();
    const id = await prestamoBase(repo);
    const r = await registrarPagoServicio(repo, pago(id, "p1", 1_200_000), "2025-03-01");
    expect(r.idempotente).toBe(false);
    expect(pagos.get(r.pagoId)).toMatchObject({
      montoInteres: 1_000_000, montoCapital: 200_000,
      saldoCapitalDespues: 9_800_000, interesPendienteDespues: 0,
    });
  });
  it("reenviar el mismo idOperacion no duplica el pago", async () => {
    const { repo, pagos } = repoEnMemoria();
    const id = await prestamoBase(repo);
    const a = await registrarPagoServicio(repo, pago(id, "p1", 700_000), "2025-03-01");
    const b = await registrarPagoServicio(repo, pago(id, "p1", 700_000), "2025-03-01");
    expect(b).toEqual({ pagoId: a.pagoId, idempotente: true });
    expect(pagos.size).toBe(1);
  });
  it("rechaza por exceso sin dejar rastro (conflicto de monto)", async () => {
    const { repo, pagos } = repoEnMemoria();
    const id = await prestamoBase(repo);
    await expect(
      registrarPagoServicio(repo, pago(id, "p1", 10_000_000 + 1_000_000 + 1), "2025-03-01"),
    ).rejects.toBeInstanceOf(PagoInvalidoError);
    expect(pagos.size).toBe(0);
  });
  it("un segundo dispositivo que paga lo mismo es rechazado por exceso", async () => {
    const { repo } = repoEnMemoria();
    const id = await prestamoBase(repo);
    await registrarPagoServicio(repo, pago(id, "movil-1", 11_000_000), "2025-03-01");
    await expect(registrarPagoServicio(repo, pago(id, "movil-2", 500_000), "2025-03-01")).rejects.toThrow(
      "excede",
    );
  });
  it("valida monto, fecha y nota", async () => {
    const { repo } = repoEnMemoria();
    const id = await prestamoBase(repo);
    await expect(registrarPagoServicio(repo, pago(id, "a", 0), "2025-03-01")).rejects.toThrow("mayor que cero");
    await expect(registrarPagoServicio(repo, pago(id, "b", 100, "01/03/2025"), "2025-03-01")).rejects.toThrow("fecha");
    await expect(
      registrarPagoServicio(repo, { ...pago(id, "c", 100), nota: "x".repeat(201) }, "2025-03-01"),
    ).rejects.toThrow("nota");
  });
  it("un pago retroactivo recalcula los pagos posteriores", async () => {
    const { repo, pagos } = repoEnMemoria();
    const id = await prestamoBase(repo);
    const tardio = await registrarPagoServicio(repo, pago(id, "t", 800_000, "2025-03-01"), "2025-03-01");
    expect(pagos.get(tardio.pagoId)).toMatchObject({ montoInteres: 800_000, montoCapital: 0, interesPendienteDespues: 200_000 });
    // el pago retroactivo cubre la cuota 1; al reproducir, 3,000 del pago tardío pasan a capital
    await registrarPagoServicio(repo, pago(id, "r", 500_000, "2025-02-01"), "2025-03-01");
    expect(pagos.get(tardio.pagoId)).toMatchObject({
      montoInteres: 500_000,
      montoCapital: 300_000,
      saldoCapitalDespues: 9_700_000,
      interesPendienteDespues: 0,
    });
  });
});

describe("eliminarPagoServicio", () => {
  it("reproduce los pagos restantes y los saldos de las cuotas", async () => {
    const { repo, pagos, cuotas } = repoEnMemoria();
    const id = await prestamoBase(repo);
    const p1 = await registrarPagoServicio(repo, { prestamoId: id, fecha: "2025-02-01", monto: 500_000, idOperacion: "1" }, "2025-03-01");
    const p2 = await registrarPagoServicio(repo, { prestamoId: id, fecha: "2025-03-01", monto: 800_000, idOperacion: "2" }, "2025-03-01");
    expect(await eliminarPagoServicio(repo, p1.pagoId)).toEqual({ eliminado: true });
    expect(pagos.get(p2.pagoId)).toMatchObject({ montoInteres: 800_000, montoCapital: 0, interesPendienteDespues: 200_000 });
    expect([...cuotas.values()].map((c) => c.pagado).sort()).toEqual([300_000, 500_000]);
  });
  it("eliminar un pago inexistente no falla", async () => {
    const { repo } = repoEnMemoria();
    expect(await eliminarPagoServicio(repo, "nada")).toEqual({ eliminado: false });
  });
});

describe("recuperación tras fallo parcial", () => {
  it("sincronizarEstado repara cuotas desactualizadas", async () => {
    const { repo, cuotas, prestamos } = repoEnMemoria();
    const id = await prestamoBase(repo);
    const r = await registrarPagoServicio(repo, { prestamoId: id, fecha: "2025-02-01", monto: 500_000, idOperacion: "1" }, "2025-02-01");
    expect(r.idempotente).toBe(false);
    for (const c of cuotas.values()) c.pagado = 0; // simula caída antes de actualizar cuotas
    await registrarPagoServicio(repo, { prestamoId: id, fecha: "2025-02-01", monto: 500_000, idOperacion: "1" }, "2025-02-01");
    const p = prestamos.get(id)!;
    const res = resumir(p, [...cuotas.values()], await repo.listarPagos(id));
    expect(res.interesPendiente).toBe(0);
    await sincronizarEstado(repo, id);
  });
});

describe("eliminarPrestamoServicio", () => {
  it("elimina cuotas y préstamo si no hay pagos", async () => {
    const { repo, prestamos, cuotas } = repoEnMemoria();
    const id = await prestamoBase(repo);
    await actualizarCuotas(repo, id, "2025-03-01");
    await eliminarPrestamoServicio(repo, id);
    expect(prestamos.size).toBe(0);
    expect(cuotas.size).toBe(0);
  });
  it("se rechaza si tiene pagos", async () => {
    const { repo } = repoEnMemoria();
    const id = await prestamoBase(repo);
    await registrarPagoServicio(repo, { prestamoId: id, fecha: "2025-02-01", monto: 100, idOperacion: "1" }, "2025-02-01");
    await expect(eliminarPrestamoServicio(repo, id)).rejects.toThrow("pagos");
  });
});
