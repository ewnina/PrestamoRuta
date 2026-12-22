import { formatearFecha, formatearMonto } from "../formato";
import { ConstructorEscPos, type ModoCorte, type PaginaCodigos } from "./escpos";

export interface DatosRecibo {
  empresa: { nombre: string; rnc?: string | null; direccion?: string | null; telefono?: string | null };
  monedaSimbolo: string;
  numeroRecibo: string;
  /** ISO yyyy-MM-dd */
  fecha: string;
  clienteNombre: string;
  numeroPrestamo: number | null;
  /** Centavos. */
  monto: number;
  montoInteres: number;
  montoCapital: number;
  saldoCapitalDespues: number;
  interesPendienteDespues: number;
  nota?: string | null;
  /** Recibo emitido sin conexión, aún no confirmado por el servidor. */
  pendienteSincronizar?: boolean;
}

export interface OpcionesImpresion {
  columnas: number;
  paginaCodigos: PaginaCodigos;
  corte: ModoCorte;
  cortarPapel: boolean;
  lineasFinales: number;
}

/**
 * Número de recibo corto y legible, derivado de la idOperacion del pago. Se usa idOperacion (y no
 * el id del servidor) porque existe desde que el pago se captura, aun sin conexión: el recibo
 * impreso offline y su reimpresión posterior llevan el mismo número.
 */
export function numeroDeRecibo(idOperacion: string): string {
  return `R-${idOperacion.replace(/[^A-Za-z0-9]/g, "").slice(-8).toUpperCase()}`;
}

export function construirRecibo(d: DatosRecibo, o: OpcionesImpresion) {
  const m = (c: number) => formatearMonto(c, d.monedaSimbolo);
  const b = new ConstructorEscPos({
    columnas: o.columnas,
    paginaCodigos: o.paginaCodigos,
    corte: o.cortarPapel ? o.corte : "ninguno",
  }).inicializar();

  b.alinear("centro");
  if (d.empresa.nombre.trim()) {
    b.negrita(true).anchoDoble(true).linea(d.empresa.nombre.toUpperCase()).anchoDoble(false).negrita(false);
  }
  if (d.empresa.rnc) b.linea(`RNC: ${d.empresa.rnc}`);
  if (d.empresa.direccion) b.linea(d.empresa.direccion);
  if (d.empresa.telefono) b.linea(`Tel: ${d.empresa.telefono}`);
  b.separador("-");
  b.negrita(true).linea("RECIBO DE PAGO").negrita(false).alinear("izq");
  b.dosColumnas(`No: ${d.numeroRecibo}`, formatearFecha(d.fecha));
  b.linea(`Cliente: ${d.clienteNombre}`);
  b.linea(`Préstamo: ${d.numeroPrestamo === null ? "Pendiente" : `#${d.numeroPrestamo}`}`);
  b.separador("-");
  b.negrita(true).dosColumnas("MONTO PAGADO", m(d.monto)).negrita(false);
  b.dosColumnas("  Aplicado a interés", m(d.montoInteres));
  b.dosColumnas("  Aplicado a capital", m(d.montoCapital));
  b.separador("-");
  b.dosColumnas("Saldo de capital", m(d.saldoCapitalDespues));
  b.dosColumnas("Interés pendiente", m(d.interesPendienteDespues));
  if (d.nota) {
    b.separador("-");
    b.linea(`Nota: ${d.nota}`);
  }
  b.separador("-");
  if (d.pendienteSincronizar) {
    b.alinear("centro").negrita(true).linea("PENDIENTE DE SINCRONIZAR").negrita(false);
    b.linea("Saldos sujetos a confirmación");
  }
  b.alinear("centro").linea("Gracias por su pago").alinear("izq");
  b.alimentar(o.lineasFinales);
  b.cortar();
  return b.construir();
}

/** Recibo de ejemplo con tildes y ñ para «Probar impresora». */
export function reciboDePrueba(o: OpcionesImpresion) {
  return construirRecibo(
    {
      empresa: { nombre: "Préstamos Ñandú SRL", rnc: "1-31-00000-1", direccion: "Calle Duarte No. 25, Santo Domingo", telefono: "809-555-0100" },
      monedaSimbolo: "RD$",
      numeroRecibo: "R-PRUEBA1",
      fecha: new Date().toISOString().slice(0, 10),
      clienteNombre: "José Peña Núñez",
      numeroPrestamo: 1,
      monto: 1_200_000,
      montoInteres: 500_000,
      montoCapital: 700_000,
      saldoCapitalDespues: 9_300_000,
      interesPendienteDespues: 0,
      nota: "Prueba: áéíóú ÁÉÍÓÚ ñ Ñ ¿? ¡!",
    },
    o,
  );
}
