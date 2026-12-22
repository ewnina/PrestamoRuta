import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { agregarOperacion, leerMeta, leerRegistros, listarOperaciones } from "./almacen";
import { generarLlave } from "./cifrado";
import { LmsDB, tablaDe } from "./db";
import { MAX_REINTENTOS, nuevaOperacionCuotas, nuevaOperacionPago } from "./outbox";
import { CLAVE_AVISOS, sincronizar } from "./sincronizacion";
import { ServidorFalso } from "./servidorFalso";
import type { AvisoReciboDifiere } from "./tipos";

let db: LmsDB;
let servidor: ServidorFalso;
let prestamoId: string;
let reloj: number;
const ahora = () => reloj;

const reparto = (montoInteres: number, montoCapital: number, saldoCapitalDespues: number, interesPendienteDespues: number) => ({
  montoInteres, montoCapital, saldoCapitalDespues, interesPendienteDespues,
});

// 2025-03-01: cuotas 1 y 2 (RD$5,000 c/u). Pagar 12,000 => 10,000 interés + 2,000 capital.
const pagoDe = (id: string, monto: number, repartoLocal = reparto(1_000_000, 200_000, 9_800_000, 0)) =>
  nuevaOperacionPago({ prestamoId, fecha: "2025-03-01", monto, nota: null, reparto: repartoLocal }, id, new Date(Date.UTC(2025, 2, 1, 12, 0, 0)));

beforeEach(async () => {
  db = new LmsDB(`lms-test-${Math.random().toString(36).slice(2)}`);
  db.usarLlave(await generarLlave());
  servidor = new ServidorFalso();
  prestamoId = await servidor.crearPrestamoBase();
  reloj = 1_000_000;
});

describe("descarga (pull)", () => {
  it("replica los datos del servidor y los guarda CIFRADOS", async () => {
    const r = await sincronizar(db, servidor, { ahora });
    expect(r.error).toBeUndefined();
    expect(r.recibidos).toBeGreaterThan(0);

    const clientes = await leerRegistros<{ nombre: string }>(db, "Cliente");
    expect(clientes.map((c) => c.nombre)).toEqual(["Ana Pérez"]);

    const fila = (await tablaDe(db, "Cliente").toArray())[0];
    const crudo = Buffer.from(fila.c).toString("latin1");
    expect(crudo).not.toContain("Ana");
    expect(crudo).not.toContain("001-1234567-8");
    expect(Object.keys(fila).sort()).toEqual(["c", "id", "prestamoId", "updatedAt"].filter((k) => k in fila).sort());
  });

  it("es incremental: guarda el cursor y repetir no duplica registros", async () => {
    await sincronizar(db, servidor, { ahora });
    const antes = await tablaDe(db, "Prestamo").count();
    expect(await leerMeta<string>(db, "cursor:Prestamo")).toBeTruthy();
    await sincronizar(db, servidor, { ahora });
    expect(await tablaDe(db, "Prestamo").count()).toBe(antes);
  });

  it("con conciliación elimina lo que ya no existe en el servidor", async () => {
    servidor.hoy = "2025-03-15";
    const op = pagoDe("p1", 1_200_000);
    await agregarOperacion(db, op);
    await sincronizar(db, servidor, { ahora });
    expect(await tablaDe(db, "Pago").count()).toBe(1);

    servidor.memoria.pagos.clear();
    await sincronizar(db, servidor, { ahora, conciliar: true });
    expect(await tablaDe(db, "Pago").count()).toBe(0);
  });
});

describe("envío (outbox)", () => {
  it("envía el pago, vacía la cola y el servidor guarda el reparto definitivo", async () => {
    await agregarOperacion(db, pagoDe("p1", 1_200_000));
    const r = await sincronizar(db, servidor, { ahora });
    expect(r).toMatchObject({ enviadas: 1, conflictos: 0, pendientes: 0 });
    expect(await listarOperaciones(db)).toHaveLength(0);
    const pagos = await leerRegistros<{ idOperacion: string; montoCapital: number }>(db, "Pago");
    expect(pagos).toHaveLength(1);
    expect(pagos[0]).toMatchObject({ idOperacion: "p1", montoCapital: 200_000 });
    expect((await leerMeta<AvisoReciboDifiere[]>(db, CLAVE_AVISOS)) ?? []).toHaveLength(0);
  });

  it("IDEMPOTENCIA: si se pierde la respuesta y se reenvía la misma operación, no se duplica el pago", async () => {
    await agregarOperacion(db, pagoDe("p1", 1_200_000));
    servidor.perderRespuesta = true;
    const primera = await sincronizar(db, servidor, { ahora });
    expect(primera.error).toBe("red");
    expect(servidor.memoria.pagos.size).toBe(1); // el servidor sí lo aplicó
    expect(await listarOperaciones(db)).toHaveLength(1); // pero el cliente no lo sabe

    servidor.perderRespuesta = false;
    reloj += 10 * 60_000;
    const segunda = await sincronizar(db, servidor, { ahora });
    expect(segunda).toMatchObject({ enviadas: 1, pendientes: 0 });
    expect(servidor.memoria.pagos.size).toBe(1);
  });

  it("sin conexión la operación se conserva, sin gastar reintentos, y se envía al volver", async () => {
    await agregarOperacion(db, pagoDe("p1", 1_200_000));
    servidor.caido = true;
    const r = await sincronizar(db, servidor, { ahora });
    expect(r).toMatchObject({ error: "red", enviadas: 0, pendientes: 1 });
    const [op] = await listarOperaciones(db);
    expect(op).toMatchObject({ estado: "pendiente", reintentos: 0 });

    servidor.caido = false;
    reloj += 10 * 60_000;
    expect((await sincronizar(db, servidor, { ahora })).enviadas).toBe(1);
  });

  it("respeta el backoff: no reintenta antes de tiempo", async () => {
    await agregarOperacion(db, pagoDe("p1", 1_200_000));
    servidor.caido = true;
    await sincronizar(db, servidor, { ahora });
    servidor.caido = false;
    const llamadasAntes = servidor.llamadas;
    const r = await sincronizar(db, servidor, { ahora }); // el reloj no avanzó
    expect(r.enviadas).toBe(0);
    expect(servidor.llamadas).toBe(llamadasAntes);
  });

  it("CONFLICTO: un pago que excede lo adeudado queda en «conflicto», visible y sin descartarse", async () => {
    // otro dispositivo ya pagó todo lo adeudado
    await servidor.memoria.repo.crearPago({
      prestamoId, fecha: "2025-03-01", monto: 11_000_000, idOperacion: "otro-dispositivo",
      montoInteres: 1_000_000, montoCapital: 10_000_000, saldoCapitalDespues: 0, interesPendienteDespues: 0,
    });
    await agregarOperacion(db, pagoDe("p1", 500_000));
    const r = await sincronizar(db, servidor, { ahora });
    expect(r).toMatchObject({ enviadas: 0, conflictos: 1, pendientes: 1 });
    const [op] = await listarOperaciones(db);
    expect(op.estado).toBe("conflicto");
    expect(op.ultimoError).toContain("excede");
    expect(servidor.memoria.pagos.size).toBe(1);
  });

  it("un conflicto bloquea las operaciones posteriores del MISMO préstamo, pero no las de otros", async () => {
    await servidor.memoria.repo.crearPago({
      prestamoId, fecha: "2025-03-01", monto: 11_000_000, idOperacion: "otro-dispositivo",
      montoInteres: 1_000_000, montoCapital: 10_000_000, saldoCapitalDespues: 0, interesPendienteDespues: 0,
    });
    const otro = (await servidor.memoria.repo.crearPrestamo({
      clienteId: "c1", fecha: "2025-01-01", monto: 10_000_000, interes: 5, cuota: 500_000, numero: 2, idOperacion: "op-b",
    })).id;

    await agregarOperacion(db, pagoDe("a1", 500_000));
    await agregarOperacion(db, { ...pagoDe("a2", 100_000), creadaEn: "2025-03-01T12:00:01.000Z" });
    await agregarOperacion(db, nuevaOperacionPago(
      { prestamoId: otro, fecha: "2025-03-01", monto: 1_200_000, nota: null, reparto: reparto(1_000_000, 200_000, 9_800_000, 0) },
      "b1", new Date(Date.UTC(2025, 2, 1, 12, 0, 2)),
    ));

    const r = await sincronizar(db, servidor, { ahora });
    expect(r).toMatchObject({ enviadas: 1, conflictos: 1 });
    const estados = Object.fromEntries((await listarOperaciones(db)).map((o) => [o.idOperacion, o.estado]));
    expect(estados).toEqual({ a1: "conflicto", a2: "pendiente" });
    expect(servidor.llamadas).toBe(2); // a1 y b1; a2 esperó
  });

  it("errores inesperados reintentan con backoff y al agotarse pasan a «error»", async () => {
    await agregarOperacion(db, pagoDe("p1", 1_200_000));
    servidor.fallaInesperada = true;
    for (let i = 0; i < MAX_REINTENTOS; i++) {
      reloj += 10 * 60_000;
      await sincronizar(db, servidor, { ahora });
    }
    const [op] = await listarOperaciones(db);
    expect(op).toMatchObject({ estado: "error", reintentos: MAX_REINTENTOS });
  });

  it("una operación «enviando» huérfana (app cerrada a medio envío) vuelve a la cola", async () => {
    const op = pagoDe("p1", 1_200_000);
    await agregarOperacion(db, { ...op, estado: "enviando" });
    expect((await sincronizar(db, servidor, { ahora })).enviadas).toBe(1);
  });

  it("actualizar cuotas es una operación más del outbox y es idempotente", async () => {
    await agregarOperacion(db, nuevaOperacionCuotas(prestamoId, "c-1"));
    await sincronizar(db, servidor, { ahora });
    expect(servidor.memoria.cuotas.size).toBe(2);
    await agregarOperacion(db, nuevaOperacionCuotas(prestamoId, "c-2"));
    await sincronizar(db, servidor, { ahora });
    expect(servidor.memoria.cuotas.size).toBe(2);
  });
});

describe("recibo impreso offline vs. saldos definitivos", () => {
  it("no genera aviso si el reparto local coincide con el definitivo", async () => {
    await agregarOperacion(db, pagoDe("p1", 1_200_000));
    await sincronizar(db, servidor, { ahora });
    expect(await leerMeta(db, CLAVE_AVISOS)).toBeUndefined();
  });

  it("genera un aviso con ambos repartos si difieren (para reimprimir el recibo corregido)", async () => {
    // el recibo offline se imprimió suponiendo que todo era capital
    const impreso = reparto(0, 1_200_000, 8_800_000, 1_000_000);
    await agregarOperacion(db, pagoDe("p1", 1_200_000, impreso));
    await sincronizar(db, servidor, { ahora });
    const avisos = (await leerMeta<AvisoReciboDifiere[]>(db, CLAVE_AVISOS))!;
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ idOperacion: "p1", impreso, definitivo: reparto(1_000_000, 200_000, 9_800_000, 0) });
  });
});
