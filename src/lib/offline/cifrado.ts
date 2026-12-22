/**
 * Cifrado en reposo de los datos locales (WebCrypto, AES-GCM 256).
 *
 * La llave es no extraíble, se genera al primer uso tras iniciar sesión y se destruye junto con
 * todos los datos al cerrar sesión. Alcance real: protege contra la lectura directa de los
 * archivos de IndexedDB del navegador y deja los datos inservibles tras el cierre de sesión.
 * NO protege contra alguien que use el navegador mientras la sesión sigue abierta.
 */

export async function generarLlave(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

export async function cifrar(llave: CryptoKey, valor: unknown): Promise<ArrayBuffer> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const claro = new TextEncoder().encode(JSON.stringify(valor));
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, llave, claro));
  const salida = new Uint8Array(iv.length + cifrado.length);
  salida.set(iv, 0);
  salida.set(cifrado, iv.length);
  return salida.buffer;
}

export async function descifrar<T>(llave: CryptoKey, datos: ArrayBuffer): Promise<T> {
  const bytes = new Uint8Array(datos);
  const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, llave, bytes.slice(12));
  return JSON.parse(new TextDecoder().decode(claro)) as T;
}
