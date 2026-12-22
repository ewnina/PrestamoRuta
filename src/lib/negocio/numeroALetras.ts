const UNIDADES = [
  "cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez",
  "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve",
];
const VEINTI = ["veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis", "veintisiete", "veintiocho", "veintinueve"];
const DECENAS = ["", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa"];
const CENTENAS = ["", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos", "setecientos", "ochocientos", "novecientos"];

/** Convierte 0..999. `apocope` convierte el "uno" final en "un" (antes de mil/millones/sustantivo). */
function menorDeMil(n: number, apocope: boolean): string {
  if (n === 100) return "cien";
  const partes: string[] = [];
  const c = Math.floor(n / 100);
  const resto = n % 100;
  if (c > 0) partes.push(CENTENAS[c]);
  if (resto > 0) {
    if (resto < 20) partes.push(UNIDADES[resto]);
    else if (resto < 30) partes.push(VEINTI[resto - 20]);
    else {
      const d = Math.floor(resto / 10);
      const u = resto % 10;
      partes.push(u === 0 ? DECENAS[d] : `${DECENAS[d]} y ${UNIDADES[u]}`);
    }
  }
  let texto = partes.join(" ");
  if (apocope) {
    texto = texto.replace(/veintiuno$/, "veintiún").replace(/\buno$/, "un");
  }
  return texto;
}

/**
 * Entero (0 a 999,999,999,999) a letras en español dominicano, en minúsculas.
 * 1,000 -> "mil"; 21,000 -> "veintiún mil"; 1,000,000 -> "un millón"; 1,000,000,000 -> "mil millones".
 */
export function numeroALetras(n: number, apocopeFinal = false): string {
  if (!Number.isInteger(n) || n < 0 || n > 999_999_999_999) {
    throw new RangeError("Número fuera de rango (0 a 999,999,999,999).");
  }
  if (n === 0) return "cero";

  const millones = Math.floor(n / 1_000_000);
  const miles = Math.floor((n % 1_000_000) / 1000);
  const unidades = n % 1000;
  const partes: string[] = [];

  if (millones > 0) {
    partes.push(millones === 1 ? "un millón" : `${numeroALetras(millones, true)} millones`);
  }
  if (miles > 0) {
    partes.push(miles === 1 ? "mil" : `${menorDeMil(miles, true)} mil`);
  }
  if (unidades > 0) partes.push(menorDeMil(unidades, apocopeFinal));
  return partes.join(" ");
}

/** "CIEN MIL PESOS DOMINICANOS CON 00/100", a partir de centavos. */
export function montoEnLetras(centavos: number, monedaNombre = "PESOS DOMINICANOS"): string {
  const pesos = Math.floor(centavos / 100);
  const cc = String(centavos % 100).padStart(2, "0");
  return `${numeroALetras(pesos, true).toUpperCase()} ${monedaNombre} CON ${cc}/100`;
}
