/**
 * Web Bluetooth (BLE/GATT) para impresoras térmicas. Solo Chrome/Edge sobre HTTPS; requiere un
 * gesto del usuario para emparejar; no existe en Safari/iOS. No soporta Bluetooth clásico (SPP).
 */

export const SERVICIOS_IMPRESORA = [
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "000018f0-0000-1000-8000-00805f9b34fb",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
];

export type EstadoBle = "sin-soporte" | "desconectada" | "conectando" | "conectada" | "error";

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Envía `datos` en trozos de `tamano` bytes con una pausa entre escrituras. */
export async function enviarEnFragmentos(
  escribir: (trozo: Uint8Array) => Promise<void>,
  datos: Uint8Array,
  tamano: number,
  pausaMs: number,
  esperar: (ms: number) => Promise<void> = dormir,
): Promise<void> {
  const t = Math.min(180, Math.max(20, Math.trunc(tamano)));
  for (let i = 0; i < datos.length; i += t) {
    await escribir(datos.slice(i, i + t));
    if (pausaMs > 0 && i + t < datos.length) await esperar(pausaMs);
  }
}

export interface OpcionesEnvio {
  chunk: number;
  pausaMs: number;
}

type Oyente = (estado: EstadoBle, detalle?: string) => void;

export class ImpresoraBle {
  private dispositivo: BluetoothDevice | null = null;
  private caracteristica: BluetoothRemoteGATTCharacteristic | null = null;
  private _estado: EstadoBle = "desconectada";
  private detalle?: string;
  private oyentes = new Set<Oyente>();
  private cola: Promise<void> = Promise.resolve();
  private desconexionManual = false;

  static soportado(): boolean {
    return typeof navigator !== "undefined" && "bluetooth" in navigator;
  }

  get estado(): EstadoBle {
    return ImpresoraBle.soportado() ? this._estado : "sin-soporte";
  }
  get nombre(): string | undefined {
    return this.dispositivo?.name;
  }
  get id(): string | undefined {
    return this.dispositivo?.id;
  }

  suscribir(oyente: Oyente): () => void {
    this.oyentes.add(oyente);
    return () => this.oyentes.delete(oyente);
  }

  private fijar(estado: EstadoBle, detalle?: string) {
    this._estado = estado;
    this.detalle = detalle;
    for (const o of this.oyentes) o(estado, detalle);
  }

  get mensaje(): string | undefined {
    return this.detalle;
  }

  /** Debe llamarse desde un gesto del usuario (clic). */
  async emparejar(): Promise<void> {
    if (!ImpresoraBle.soportado()) throw new Error("Este navegador no soporta Web Bluetooth (usa Chrome o Edge).");
    try {
      const dispositivo = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: SERVICIOS_IMPRESORA,
      });
      this.usar(dispositivo);
      await this.conectar();
    } catch (e) {
      if (e instanceof DOMException && e.name === "NotFoundError") {
        this.fijar("desconectada");
        throw new Error("No se seleccionó ninguna impresora.");
      }
      throw e;
    }
  }

  /** Reutiliza un dispositivo ya autorizado (getDevices) sin volver a mostrar el selector. */
  async reconectarGuardado(id: string): Promise<boolean> {
    if (!ImpresoraBle.soportado()) return false;
    const bt = navigator.bluetooth as Bluetooth & { getDevices?: () => Promise<BluetoothDevice[]> };
    if (!bt.getDevices) return false;
    const encontrado = (await bt.getDevices()).find((d) => d.id === id);
    if (!encontrado) return false;
    this.usar(encontrado);
    await this.conectar();
    return true;
  }

  private usar(dispositivo: BluetoothDevice) {
    this.dispositivo?.removeEventListener("gattserverdisconnected", this.alDesconectar);
    this.dispositivo = dispositivo;
    this.desconexionManual = false;
    dispositivo.addEventListener("gattserverdisconnected", this.alDesconectar);
  }

  private alDesconectar = () => {
    this.caracteristica = null;
    this.fijar("desconectada");
    if (!this.desconexionManual) void this.reintentar();
  };

  /** Reconexión automática con espera creciente (1 s, 2 s, 4 s). */
  private async reintentar(): Promise<void> {
    for (const espera of [1000, 2000, 4000]) {
      await dormir(espera);
      if (this.desconexionManual || this._estado === "conectada") return;
      try {
        await this.conectar();
        return;
      } catch {
        /* se vuelve a intentar */
      }
    }
    this.fijar("error", "No se pudo reconectar con la impresora.");
  }

  async conectar(): Promise<void> {
    if (!this.dispositivo?.gatt) throw new Error("Primero empareja una impresora.");
    this.fijar("conectando");
    try {
      const servidor = this.dispositivo.gatt.connected ? this.dispositivo.gatt : await this.dispositivo.gatt.connect();
      this.caracteristica = await this.buscarCaracteristica(servidor);
      this.fijar("conectada");
    } catch (e) {
      this.caracteristica = null;
      this.fijar("error", e instanceof Error ? e.message : "Error de conexión.");
      throw e;
    }
  }

  private async buscarCaracteristica(servidor: BluetoothRemoteGATTServer) {
    for (const uuid of SERVICIOS_IMPRESORA) {
      let servicio: BluetoothRemoteGATTService;
      try {
        servicio = await servidor.getPrimaryService(uuid);
      } catch {
        continue;
      }
      for (const c of await servicio.getCharacteristics()) {
        if (c.properties.write || c.properties.writeWithoutResponse) return c;
      }
    }
    throw new Error("No se encontró una característica de escritura en la impresora (¿es BLE?).");
  }

  async desconectar(): Promise<void> {
    this.desconexionManual = true;
    this.dispositivo?.gatt?.disconnect();
    this.caracteristica = null;
    this.fijar("desconectada");
  }

  /** Encola la impresión para que dos recibos seguidos no se mezclen. */
  imprimir(bytes: Uint8Array, opciones: OpcionesEnvio): Promise<void> {
    const tarea = this.cola.then(async () => {
      if (!this.caracteristica) await this.conectar();
      const c = this.caracteristica!;
      const escribir = async (trozo: Uint8Array) => {
        // Se copia a un ArrayBuffer propio: algunas versiones de Chrome rechazan vistas sobre buffers compartidos.
        const copia = trozo.slice().buffer;
        if (c.properties.writeWithoutResponse) await c.writeValueWithoutResponse(copia);
        else await c.writeValueWithResponse(copia);
      };
      await enviarEnFragmentos(escribir, bytes, opciones.chunk, opciones.pausaMs);
    });
    this.cola = tarea.catch(() => undefined);
    return tarea;
  }
}

/** Instancia única: la conexión sobrevive a la navegación entre pantallas. */
export const impresoraBle = new ImpresoraBle();
