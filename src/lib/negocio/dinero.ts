/**
 * Cociente numerador/denominador redondeado con MidpointRounding.AwayFromZero.
 * Opera solo con enteros para evitar errores de coma flotante (x.5 impreciso).
 */
export function dividirRedondeando(numerador: number, denominador: number): number {
  const signo = numerador < 0 ? -1 : 1;
  const n = Math.abs(numerador);
  return signo * Math.floor((2 * n + denominador) / (2 * denominador));
}

/** round2(monto × interes / 100) en centavos. `interes` admite hasta 2 decimales. */
export function calcularCuota(montoCentavos: number, interesPorcentaje: number): number {
  const puntosBase = Math.round(interesPorcentaje * 100);
  return dividirRedondeando(montoCentavos * puntosBase, 10000);
}

/** Cuota de la etapa 2: Cuota / 2 redondeada hacia arriba en el medio centavo. */
export function mitadCuota(cuotaCentavos: number): number {
  return dividirRedondeando(cuotaCentavos, 2);
}
