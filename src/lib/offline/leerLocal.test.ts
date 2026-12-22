import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { agregarOperacion } from "./almacen";
import { generarLlave } from "./cifrado";
import { LmsDB } from "./db";
import { cargarDatosLocales, reciboDePago } from "./leerLocal";
import { nuevaOperacionPago } from "./outbox";
import { sincronizar } from "./sincronizacion";
import { ServidorFalso } from "./servidorFalso";

let db: LmsDB;
let servidor: ServidorFalso;
let prestamoId: string;

beforeEach(async () => {
  db = new LmsDB(`lms-leer-${Math.random().toString(36).slice(2)}`);
  db.usarLlave(await generarLlave());
  servidor = new ServidorFalso();
  prestamoId = await servidor.crearPrestamoBase();
});

describe("cargarDatosLocales", () => {
  it("sin datos replicados indica que no hay nada que mostrar", async () => {
    const d = await cargarDatosLocales(db, "2025-03-01");
    expect(d).toMatchObject({ hayDatos: false, cartera: [], operaciones: [] });
  });

  it("tras sincronizar expone clientes y cartera calculada con resumir()", async () => {
    await sincronizar(db, servidor);
    const d = await cargarDatosLocales(db, "2025-03-01");
    expect(d.hayDatos).toBe(true);
    expect(d.clientes.map((c) => c.nombre)).toEqual(["Ana Pérez"]);
    expect(d.cartera).toHaveLength(1);
    expect(d.cartera[0]).toMatchObject({ clienteNombre: "Ana Pérez", numero: 1 });
    expect(d.cartera[0].resumen).toMatchObject({ mesesAtraso: 2, interesPendiente: 1_000_000, estado: "Atrasado" });
    expect(d.ultimaSync).toBeTruthy();
  });

  it("OFFLINE: un pago pendiente se refleja en el saldo sin tocar el servidor", async () => {
    await sincronizar(db, servidor);
    servidor.caido = true;
    await agregarOperacion(
      db,
      nuevaOperacionPago(
        {
          prestamoId,
          fecha: "2025-03-01",
          monto: 1_200_000,
          nota: "abono",
          reparto: { montoInteres: 1_000_000, montoCapital: 200_000, saldoCapitalDespues: 9_800_000, interesPendienteDespues: 0 },
        },
        "offline-1",
      ),
    );
    const d = await cargarDatosLocales(db, "2025-03-01");
    const f = d.cartera[0];
    expect(f.pendientes).toBe(1);
    expect(f.resumen).toMatchObject({ saldoCapital: 9_800_000, interesPendiente: 0, estado: "Al día" });
    expect(f.pagos.find((p) => p.pendiente)).toMatchObject({ idOperacion: "offline-1", nota: "abono" });
    expect(f.base.pagos).toHaveLength(0);
    expect(servidor.memoria.pagos.size).toBe(0);
  });
});

describe("reciboDePago", () => {
  const base = {
    idOperacion: "abc-12345678",
    fecha: "2025-03-01",
    monto: 1_200_000,
    montoInteres: 1_000_000,
    montoCapital: 200_000,
    saldoCapitalDespues: 9_800_000,
    interesPendienteDespues: 0,
    nota: null,
  };
  const cfg = { empresa: "Ruta SRL", monedaSimbolo: "RD$", rnc: "1-31" };

  it("marca «pendiente de sincronizar» solo si el pago está pendiente", () => {
    expect(reciboDePago(cfg, { clienteNombre: "Ana", numero: 1 }, { ...base, pendiente: true }).pendienteSincronizar).toBe(true);
    expect(reciboDePago(cfg, { clienteNombre: "Ana", numero: 1 }, base).pendienteSincronizar).toBe(false);
  });
  it("el número de recibo sale de la idOperacion (igual offline y online)", () => {
    expect(reciboDePago(cfg, { clienteNombre: "Ana", numero: 1 }, base).numeroRecibo).toBe("R-12345678");
  });
  it("sin configuración replicada usa valores seguros", () => {
    const r = reciboDePago(null, { clienteNombre: "Ana", numero: null }, base);
    expect(r.monedaSimbolo).toBe("RD$");
    expect(r.empresa.nombre).toBe("");
  });
});
