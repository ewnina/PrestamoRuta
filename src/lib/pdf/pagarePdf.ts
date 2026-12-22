import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Parrafo } from "../negocio/pagare";
import { TINOS_BOLD_B64, TINOS_REGULAR_B64 } from "./fuentes";

/** Oficio: 8.5 x 13 pulgadas, en puntos (72 pt = 1 in). */
export const PAGINA_OFICIO = { ancho: 612, alto: 936 } as const;

const MARGEN = 72;
const MARGEN_VERTICAL = 60;
const TAMANO = 12;
const INTERLINEADO = 16;
const ESPACIO_PARRAFO = 9;
const NEGRO = rgb(0, 0, 0);

export interface OpcionesPagarePdf {
  titulo: string;
  parrafos: Parrafo[];
  deudor: { nombre: string; cedula?: string };
  acreedor?: { empresa: string; representante?: string };
  testigos: boolean;
  notario: boolean;
}

interface Palabra {
  texto: string;
  negrita: boolean;
}

/** Unidad = palabra que puede estar formada por varios trozos pegados (p. ej. «**5%**,»). */
type Unidad = Palabra[];

export function aUnidades(parrafo: Parrafo): Unidad[] {
  const unidades: Unidad[] = [];
  let pegar = false;
  for (const seg of parrafo) {
    for (const parte of seg.texto.split(/(\s+)/)) {
      if (!parte) continue;
      if (/^\s+$/.test(parte)) {
        pegar = false;
        continue;
      }
      const trozo = { texto: parte, negrita: seg.negrita };
      if (pegar && unidades.length > 0) unidades[unidades.length - 1].push(trozo);
      else unidades.push([trozo]);
      pegar = true;
    }
  }
  return unidades;
}

export async function generarPagarePdf(opciones: OpcionesPagarePdf): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  pdf.setTitle(opciones.titulo);
  pdf.setProducer("LMS");
  const normal = await pdf.embedFont(Buffer.from(TINOS_REGULAR_B64, "base64"), { subset: true });
  const negrita = await pdf.embedFont(Buffer.from(TINOS_BOLD_B64, "base64"), { subset: true });

  const anchoUtil = PAGINA_OFICIO.ancho - MARGEN * 2;
  const limiteInferior = MARGEN_VERTICAL;
  let pagina: PDFPage;
  let y = 0;

  const nuevaPagina = () => {
    pagina = pdf.addPage([PAGINA_OFICIO.ancho, PAGINA_OFICIO.alto]);
    y = PAGINA_OFICIO.alto - MARGEN_VERTICAL;
  };
  const asegurarEspacio = (alto: number) => {
    if (y - alto < limiteInferior) nuevaPagina();
  };
  const fuente = (b: boolean): PDFFont => (b ? negrita : normal);

  nuevaPagina();

  // Título centrado
  const titulo = opciones.titulo.toUpperCase();
  const tamanoTitulo = 17;
  const anchoTitulo = negrita.widthOfTextAtSize(titulo, tamanoTitulo);
  pagina!.drawText(titulo, {
    x: (PAGINA_OFICIO.ancho - anchoTitulo) / 2,
    y,
    size: tamanoTitulo,
    font: negrita,
    color: NEGRO,
  });
  y -= tamanoTitulo + 20;

  // Párrafos justificados con negritas mezcladas
  const escribirParrafo = (parrafo: Parrafo, tamano: number, interlineado: number) => {
    const espacio = normal.widthOfTextAtSize(" ", tamano);
    const anchoUnidad = (u: Unidad) =>
      u.reduce((t, p) => t + fuente(p.negrita).widthOfTextAtSize(p.texto, tamano), 0);
    let linea: { unidad: Unidad; ancho: number }[] = [];
    let anchoLinea = 0;

    const dibujarLinea = (ultima: boolean) => {
      asegurarEspacio(interlineado);
      const huecos = linea.length - 1;
      const suma = linea.reduce((t, p) => t + p.ancho, 0);
      const extra = !ultima && huecos > 0 ? (anchoUtil - suma) / huecos : espacio;
      let x = MARGEN;
      for (const { unidad, ancho } of linea) {
        let xp = x;
        for (const p of unidad) {
          pagina!.drawText(p.texto, { x: xp, y, size: tamano, font: fuente(p.negrita), color: NEGRO });
          xp += fuente(p.negrita).widthOfTextAtSize(p.texto, tamano);
        }
        x += ancho + extra;
      }
      y -= interlineado;
      linea = [];
      anchoLinea = 0;
    };

    for (const unidad of aUnidades(parrafo)) {
      const ancho = anchoUnidad(unidad);
      const necesario = anchoLinea + (linea.length > 0 ? espacio : 0) + ancho;
      if (linea.length > 0 && necesario > anchoUtil) dibujarLinea(false);
      anchoLinea += (linea.length > 0 ? espacio : 0) + ancho;
      linea.push({ unidad, ancho });
    }
    if (linea.length > 0) dibujarLinea(true);
  };

  for (const parrafo of opciones.parrafos) {
    escribirParrafo(parrafo, TAMANO, INTERLINEADO);
    y -= ESPACIO_PARRAFO;
  }

  // Firmas
  const columna = (anchoUtil - 36) / 2;
  const xIzq = MARGEN;
  const xDer = MARGEN + columna + 36;

  const firma = (x: number, rotulo: string, lineas: string[]) => {
    pagina!.drawLine({ start: { x, y }, end: { x: x + columna, y }, thickness: 0.8, color: NEGRO });
    let yy = y - 14;
    pagina!.drawText(rotulo, { x, y: yy, size: 11, font: negrita, color: NEGRO });
    for (const l of lineas) {
      yy -= 14;
      pagina!.drawText(l, { x, y: yy, size: 10.5, font: normal, color: NEGRO });
    }
  };

  y -= 40;
  asegurarEspacio(110);
  const deudorLineas = [opciones.deudor.nombre, ...(opciones.deudor.cedula ? [`Cédula No. ${opciones.deudor.cedula}`] : [])];
  firma(xIzq, "EL DEUDOR", deudorLineas);
  if (opciones.acreedor?.empresa) {
    const acreedorLineas = [opciones.acreedor.empresa, ...(opciones.acreedor.representante ? [opciones.acreedor.representante] : [])];
    firma(xDer, "EL ACREEDOR", acreedorLineas);
  }
  y -= 60;

  if (opciones.testigos) {
    asegurarEspacio(100);
    firma(xIzq, "TESTIGO", ["Nombre y cédula:"]);
    firma(xDer, "TESTIGO", ["Nombre y cédula:"]);
    y -= 52;
  }

  if (opciones.notario) {
    asegurarEspacio(125);
    escribirParrafo(
      [
        {
          texto:
            "Yo, ________________________________, Notario Público de los del Número de ________________, matrícula No. __________, CERTIFICO Y DOY FE que las firmas que anteceden fueron puestas libre y voluntariamente en mi presencia por las personas que las estamparon, de cuyas generales y calidades doy fe, y que son las que acostumbran usar en todos sus actos.",
          negrita: false,
        },
      ],
      11,
      INTERLINEADO - 1,
    );
    y -= 44;
    asegurarEspacio(40);
    const x = (PAGINA_OFICIO.ancho - columna) / 2;
    pagina!.drawLine({ start: { x, y }, end: { x: x + columna, y }, thickness: 0.8, color: NEGRO });
    const rotulo = "NOTARIO PÚBLICO";
    pagina!.drawText(rotulo, {
      x: (PAGINA_OFICIO.ancho - negrita.widthOfTextAtSize(rotulo, 11)) / 2,
      y: y - 14,
      size: 11,
      font: negrita,
      color: NEGRO,
    });
  }

  // Numeración solo si hay más de una página
  const paginas = pdf.getPages();
  if (paginas.length > 1) {
    paginas.forEach((p, i) => {
      const t = `Página ${i + 1} de ${paginas.length}`;
      p.drawText(t, {
        x: (PAGINA_OFICIO.ancho - normal.widthOfTextAtSize(t, 9)) / 2,
        y: 36,
        size: 9,
        font: normal,
        color: NEGRO,
      });
    });
  }

  return pdf.save();
}
