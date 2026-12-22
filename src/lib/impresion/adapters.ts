import { cargarAjustes, type AjustesImpresora } from "./ajustes";
import { ImpresoraBle, impresoraBle } from "./bluetooth";
import { PERFILES } from "./escpos";

export interface ReciboImprimible {
  bytes: Uint8Array;
  /** Versión en texto plano (vista previa y respaldo). */
  texto: string;
}

export type EstadoImpresora = "lista" | "conectando" | "desconectada" | "error" | "sin-soporte";

export interface ImpresoraAdapter {
  readonly nombre: string;
  /** Debe llamarse desde un gesto del usuario cuando requiera emparejar. */
  conectar(): Promise<void>;
  imprimir(recibo: ReciboImprimible): Promise<void>;
  estado(): EstadoImpresora;
}

export class BluetoothBleAdapter implements ImpresoraAdapter {
  readonly nombre = "Bluetooth (BLE)";
  constructor(private readonly ajustes: () => AjustesImpresora = cargarAjustes) {}

  estado(): EstadoImpresora {
    switch (impresoraBle.estado) {
      case "conectada": return "lista";
      case "conectando": return "conectando";
      case "sin-soporte": return "sin-soporte";
      case "error": return "error";
      default: return "desconectada";
    }
  }

  async conectar(): Promise<void> {
    if (!ImpresoraBle.soportado()) {
      throw new Error("Web Bluetooth no está disponible en este navegador. Usa Chrome o Edge (HTTPS) o cambia el método de impresión.");
    }
    if (impresoraBle.estado === "conectada") return;
    const guardado = this.ajustes().dispositivoId;
    if (guardado) {
      try {
        if (await impresoraBle.reconectarGuardado(guardado)) return;
      } catch {
        /* se cae al selector de dispositivos */
      }
    }
    await impresoraBle.emparejar();
  }

  async imprimir(recibo: ReciboImprimible): Promise<void> {
    await this.conectar();
    const { chunk, pausaMs } = this.ajustes();
    await impresoraBle.imprimir(recibo.bytes, { chunk, pausaMs });
  }
}

function escaparHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Respaldo: imprime con el diálogo del sistema (window.print) a 58/80 mm. */
export class VistaPreviaHtmlAdapter implements ImpresoraAdapter {
  readonly nombre = "Impresión del sistema";
  constructor(private readonly papelMm: number = PERFILES.termica58.papelMm) {}

  estado(): EstadoImpresora {
    return typeof window === "undefined" ? "sin-soporte" : "lista";
  }
  async conectar(): Promise<void> {}

  imprimir(recibo: ReciboImprimible): Promise<void> {
    return new Promise((resolve, reject) => {
      if (typeof document === "undefined") return reject(new Error("La impresión del sistema solo está disponible en el navegador."));
      const marco = document.createElement("iframe");
      marco.setAttribute("aria-hidden", "true");
      marco.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
      marco.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>Recibo</title><style>
        @page { size: ${this.papelMm}mm auto; margin: 2mm; }
        body { margin: 0; }
        pre { margin: 0; font: 12px/1.25 "Courier New", monospace; white-space: pre; }
      </style></head><body><pre>${escaparHtml(recibo.texto)}</pre></body></html>`;
      marco.onload = () => {
        try {
          marco.contentWindow?.focus();
          marco.contentWindow?.print();
          resolve();
        } catch (e) {
          reject(e instanceof Error ? e : new Error("No se pudo abrir el diálogo de impresión."));
        } finally {
          setTimeout(() => marco.remove(), 60_000);
        }
      };
      document.body.appendChild(marco);
    });
  }
}

/** Android: entrega los bytes a la app RawBT (impresoras Bluetooth clásicas SPP). Esquema sin validar en hardware. */
export class RawBtAdapter implements ImpresoraAdapter {
  readonly nombre = "RawBT (Android)";
  estado(): EstadoImpresora {
    return typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent) ? "lista" : "sin-soporte";
  }
  async conectar(): Promise<void> {}

  async imprimir(recibo: ReciboImprimible): Promise<void> {
    let binario = "";
    for (const b of recibo.bytes) binario += String.fromCharCode(b);
    window.location.href = `rawbt:base64,${btoa(binario)}`;
  }
}

export function crearAdapter(a: AjustesImpresora): ImpresoraAdapter {
  switch (a.adaptador) {
    case "html": return new VistaPreviaHtmlAdapter(PERFILES[a.perfil].papelMm);
    case "rawbt": return new RawBtAdapter();
    default: return new BluetoothBleAdapter(() => a);
  }
}
