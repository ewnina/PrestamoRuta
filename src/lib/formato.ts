/** Cultura fija en-US para números (1,000.50) y fechas dd/MM/yyyy. Montos en centavos. */

export function formatearMonto(centavos: number, simbolo = "RD$"): string {
  const negativo = centavos < 0;
  const abs = Math.abs(centavos);
  const enteros = Math.floor(abs / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const decimales = String(abs % 100).padStart(2, "0");
  return `${negativo ? "-" : ""}${simbolo}${enteros}.${decimales}`;
}

export function formatearFecha(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** "1,000.50" -> 100050. Devuelve null si no es un monto válido (máx. 2 decimales). */
export function pesosACentavos(texto: string): number | null {
  const limpio = texto.trim().replace(/,/g, "");
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(limpio);
  if (!m) return null;
  const centavos = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
  return Number.isSafeInteger(centavos) ? centavos : null;
}

/** 100050 -> "1000.50" (sin separadores, para campos de formulario). */
export function centavosAPesos(centavos: number): string {
  return `${Math.floor(centavos / 100)}.${String(centavos % 100).padStart(2, "0")}`;
}
