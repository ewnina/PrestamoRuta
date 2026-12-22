import type { PagoCartera } from "@/lib/cartera-tipos";
import { numeroDeRecibo, type DatosRecibo } from "@/lib/impresion/recibo";
import { CLAVE_AVISOS, CLAVE_ULTIMA_SYNC } from "./sincronizacion";
import { leerMeta, leerRegistros, listarOperaciones } from "./almacen";
import type { LmsDB } from "./db";
import type { AvisoReciboDifiere, OperacionOutbox } from "./tipos";
import { construirCarteraLocal, type CarteraLocalItem } from "./vistaLocal";

type Crudos = Parameters<typeof construirCarteraLocal>[0];

export interface ClienteLocal {
  id: string;
  nombre: string;
  cedula?: string | null;
  telefono1?: string | null;
  telefono2?: string | null;
  direccion?: string | null;
  dondeTrabaja?: string | null;
}

export interface ConfiguracionLocal {
  empresa: string;
  rnc?: string | null;
  direccion?: string | null;
  telefono?: string | null;
  monedaSimbolo: string;
}

export interface DatosLocales {
  hayDatos: boolean;
  cartera: CarteraLocalItem[];
  clientes: ClienteLocal[];
  operaciones: OperacionOutbox[];
  avisos: AvisoReciboDifiere[];
  configuracion: ConfiguracionLocal | null;
  ultimaSync?: string;
}

export const DATOS_VACIOS: DatosLocales = {
  hayDatos: false,
  cartera: [],
  clientes: [],
  operaciones: [],
  avisos: [],
  configuracion: null,
};

/** Lee y descifra toda la réplica local y compone la cartera con los pagos pendientes encima. */
export async function cargarDatosLocales(db: LmsDB, hoy: string): Promise<DatosLocales> {
  const [clientes, prestamos, cuotas, pagos, configs, operaciones, avisos, ultimaSync] = await Promise.all([
    leerRegistros<ClienteLocal>(db, "Cliente"),
    leerRegistros<Crudos["prestamos"][number]>(db, "Prestamo"),
    leerRegistros<Crudos["cuotas"][number]>(db, "Cuota"),
    leerRegistros<Crudos["pagos"][number]>(db, "Pago"),
    leerRegistros<ConfiguracionLocal>(db, "Configuracion"),
    listarOperaciones(db),
    leerMeta<AvisoReciboDifiere[]>(db, CLAVE_AVISOS),
    leerMeta<string>(db, CLAVE_ULTIMA_SYNC),
  ]);

  return {
    hayDatos: prestamos.length > 0 || clientes.length > 0,
    cartera: construirCarteraLocal({ clientes, prestamos, cuotas, pagos, operaciones, hoy }),
    clientes: clientes.sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    operaciones,
    avisos: avisos ?? [],
    configuracion: configs[0] ?? null,
    ultimaSync,
  };
}

/** Datos del recibo de un pago (confirmado o pendiente) con la configuración replicada. */
export function reciboDePago(
  configuracion: ConfiguracionLocal | null,
  prestamo: Pick<CarteraLocalItem, "clienteNombre" | "numero">,
  pago: Pick<
    PagoCartera,
    "idOperacion" | "fecha" | "monto" | "montoInteres" | "montoCapital" | "saldoCapitalDespues" | "interesPendienteDespues" | "nota" | "pendiente"
  >,
): DatosRecibo {
  return {
    empresa: {
      nombre: configuracion?.empresa ?? "",
      rnc: configuracion?.rnc,
      direccion: configuracion?.direccion,
      telefono: configuracion?.telefono,
    },
    monedaSimbolo: configuracion?.monedaSimbolo ?? "RD$",
    numeroRecibo: numeroDeRecibo(pago.idOperacion),
    fecha: pago.fecha,
    clienteNombre: prestamo.clienteNombre,
    numeroPrestamo: prestamo.numero,
    monto: pago.monto,
    montoInteres: pago.montoInteres,
    montoCapital: pago.montoCapital,
    saldoCapitalDespues: pago.saldoCapitalDespues,
    interesPendienteDespues: pago.interesPendienteDespues,
    nota: pago.nota,
    pendienteSincronizar: pago.pendiente === true,
  };
}
