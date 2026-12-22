// Regenera src/lib/pdf/fuentes.ts con Tinos (métricas de Times New Roman, licencia SIL OFL 1.1)
// embebida en base64, para que el PDF no dependa de fuentes del sistema ni de rutas en el despliegue.
// Uso: node scripts/generar-fuentes.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const base = "node_modules/@fontsource/tinos/files";
const b64 = (archivo) => readFileSync(`${base}/${archivo}`).toString("base64");

const salida = `// Generado por scripts/generar-fuentes.mjs. No editar a mano.
// Tinos © The Tinos Project Authors, SIL Open Font License 1.1.
export const TINOS_REGULAR_B64 = "${b64("tinos-latin-400-normal.woff")}";
export const TINOS_BOLD_B64 = "${b64("tinos-latin-700-normal.woff")}";
`;

mkdirSync("src/lib/pdf", { recursive: true });
writeFileSync("src/lib/pdf/fuentes.ts", salida);
console.log("src/lib/pdf/fuentes.ts generado");
