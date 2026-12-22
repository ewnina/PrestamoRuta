import { repoEnMemoria } from "@/lib/negocio/repoMemoria";
import { crearPrestamoServicio, registrarPagoServicio, actualizarCuotas } from "@/lib/negocio/servicio";
import { PagoInvalidoError } from "@/lib/negocio/tipos";
import { ErrorRemoto, type Modelo, type OperacionOutbox, type Remoto, type RegistroRemoto } from "./tipos";

/**
 * Servidor de pruebas: ejecuta la lógica de negocio REAL (servicio.ts) sobre un repositorio en
 * memoria y simula la red (caída, respuesta perdida). Lo usan los tests de sincronización.
 */
export class ServidorFalso implements Remoto {
  readonly memoria = repoEnMemoria(["c1"]);
  readonly clientes = new Map<string, RegistroRemoto>();
  caido = false;
  /** Ejecuta la operación pero «pierde» la respuesta (la red cae justo después). */
  perderRespuesta = false;
  fallaInesperada = false;
  llamadas = 0;
  hoy = "2025-03-15";

  private reloj = 0;
  private sellos = new Map<string, { firma: string; updatedAt: string }>();

  constructor() {
    this.clientes.set("c1", { id: "c1", updatedAt: "", nombre: "Ana Pérez", cedula: "001-1234567-8" });
  }

  async crearPrestamoBase(): Promise<string> {
    const r = await crearPrestamoServicio(this.memoria.repo, {
      clienteId: "c1", fecha: "2025-01-01", monto: 10_000_000, interes: 5, idOperacion: "op-base",
    });
    return r.prestamoId;
  }

  private instantanea(): Map<string, { modelo: Modelo; registro: Record<string, unknown> }> {
    const salida = new Map<string, { modelo: Modelo; registro: Record<string, unknown> }>();
    for (const c of this.clientes.values()) salida.set(`Cliente:${c.id}`, { modelo: "Cliente", registro: { ...c } });
    for (const p of this.memoria.prestamos.values()) salida.set(`Prestamo:${p.id}`, { modelo: "Prestamo", registro: { ...p } });
    for (const c of this.memoria.cuotas.values()) salida.set(`Cuota:${c.id}`, { modelo: "Cuota", registro: { ...c } });
    for (const p of this.memoria.pagos.values()) salida.set(`Pago:${p.id}`, { modelo: "Pago", registro: { ...p } });
    return salida;
  }

  /** Asigna un `updatedAt` nuevo a lo que cambió desde la última vez, como haría DynamoDB. */
  private sellar(): Map<string, { modelo: Modelo; registro: RegistroRemoto }> {
    const resultado = new Map<string, { modelo: Modelo; registro: RegistroRemoto }>();
    for (const [clave, { modelo, registro }] of this.instantanea()) {
      const { updatedAt: _ignorado, ...sinSello } = registro as Record<string, unknown>;
      void _ignorado;
      const firma = JSON.stringify(sinSello);
      let sello = this.sellos.get(clave);
      if (!sello || sello.firma !== firma) {
        this.reloj += 1;
        sello = { firma, updatedAt: `2025-03-15T00:00:${String(this.reloj).padStart(2, "0")}.000Z` };
        this.sellos.set(clave, sello);
      }
      resultado.set(clave, { modelo, registro: { ...sinSello, id: registro.id as string, updatedAt: sello.updatedAt } });
    }
    return resultado;
  }

  async leerCambios(modelo: Modelo, desde: string | null): Promise<RegistroRemoto[]> {
    this.exigirRed();
    return [...this.sellar().values()]
      .filter((x) => x.modelo === modelo && (desde === null || x.registro.updatedAt >= desde))
      .map((x) => x.registro);
  }

  async leerIds(modelo: Modelo): Promise<string[]> {
    this.exigirRed();
    return [...this.sellar().values()].filter((x) => x.modelo === modelo).map((x) => x.registro.id);
  }

  async ejecutar(op: OperacionOutbox): Promise<void> {
    this.llamadas += 1;
    this.exigirRed();
    if (this.fallaInesperada) throw new Error("boom");
    try {
      if (op.tipo === "registrarPago") {
        await registrarPagoServicio(
          this.memoria.repo,
          { ...op.payload, idOperacion: op.idOperacion },
          this.hoy,
        );
      } else {
        await actualizarCuotas(this.memoria.repo, op.payload.prestamoId, this.hoy);
      }
    } catch (e) {
      if (e instanceof PagoInvalidoError || e instanceof Error) throw new ErrorRemoto("negocio", e.message);
      throw e;
    }
    if (this.perderRespuesta) throw new ErrorRemoto("red", "Respuesta perdida");
  }

  private exigirRed() {
    if (this.caido) throw new ErrorRemoto("red", "Sin conexión");
  }
}
