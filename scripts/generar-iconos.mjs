// Genera los íconos PWA (PNG) sin dependencias externas. Uso: node scripts/generar-iconos.mjs
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const FONDO = [0x34, 0x3a, 0x40, 255];
const BLANCO = [255, 255, 255, 255];
const AZUL = [0x00, 0x7b, 0xff, 255];

const tablaCrc = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = tablaCrc[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const trozo = (tipo, datos) => {
  const cabecera = Buffer.alloc(8);
  cabecera.writeUInt32BE(datos.length, 0);
  cabecera.write(tipo, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([cabecera.subarray(4), datos])), 0);
  return Buffer.concat([cabecera, datos, crc]);
};

function png(tam, pixel) {
  const crudo = Buffer.alloc((tam * 4 + 1) * tam);
  for (let y = 0; y < tam; y++) {
    crudo[y * (tam * 4 + 1)] = 0;
    for (let x = 0; x < tam; x++) {
      const [r, g, b, a] = pixel(x / tam, y / tam);
      crudo.set([r, g, b, a], y * (tam * 4 + 1) + 1 + x * 4);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tam, 0);
  ihdr.writeUInt32BE(tam, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    trozo("IHDR", ihdr),
    trozo("IDAT", deflateSync(crudo)),
    trozo("IEND", Buffer.alloc(0)),
  ]);
}

// Una «L» blanca con un punto azul; `margen` deja la zona segura para íconos maskable.
const dibujo = (margen) => (u, v) => {
  const x = (u - margen) / (1 - 2 * margen);
  const y = (v - margen) / (1 - 2 * margen);
  const dentro = x >= 0 && x <= 1 && y >= 0 && y <= 1;
  if (dentro) {
    if (x >= 0.22 && x <= 0.42 && y >= 0.12 && y <= 0.88) return BLANCO;
    if (x >= 0.22 && x <= 0.8 && y >= 0.68 && y <= 0.88) return BLANCO;
    if ((x - 0.7) ** 2 + (y - 0.28) ** 2 <= 0.012) return AZUL;
  }
  return FONDO;
};

mkdirSync("public/icons", { recursive: true });
const salidas = [
  ["icon-192.png", 192, 0.14],
  ["icon-512.png", 512, 0.14],
  ["maskable-512.png", 512, 0.26],
  ["apple-touch-icon.png", 180, 0.18],
];
for (const [nombre, tam, margen] of salidas) {
  writeFileSync(`public/icons/${nombre}`, png(tam, dibujo(margen)));
  console.log(`public/icons/${nombre}`);
}
