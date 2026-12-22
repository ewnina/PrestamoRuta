"use client";

import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { ajustesPorPerfil, type TipoAdaptador } from "@/lib/impresion/ajustes";
import { ImpresoraBle, impresoraBle } from "@/lib/impresion/bluetooth";
import { PERFILES, type PaginaCodigos, type PerfilImpresora } from "@/lib/impresion/escpos";
import { useAjustesImpresora, useEstadoBle, useImprimirRecibo } from "./useImpresora";

const ETIQUETA_ESTADO = {
  "sin-soporte": "Este navegador no soporta Web Bluetooth",
  desconectada: "Desconectada",
  conectando: "Conectando…",
  conectada: "Conectada",
  error: "Error de conexión",
} as const;

const PAGINAS: { valor: PaginaCodigos; texto: string }[] = [
  { valor: "cp858", texto: "CP858 (PC858 — tildes, ñ y €)" },
  { valor: "cp850", texto: "CP850 (PC850 — tildes y ñ)" },
  { valor: "cp437", texto: "CP437 (sin Á Í Ó Ú)" },
  { valor: "cp1252", texto: "CP1252 (WPC1252)" },
];

export function PanelImpresora() {
  const { ajustes, actualizar } = useAjustesImpresora();
  const estado = useEstadoBle();
  const { imprimirPrueba, imprimiendo } = useImprimirRecibo();
  const { mostrar } = useToast();

  const esBle = ajustes.adaptador === "ble";

  async function emparejar() {
    try {
      await impresoraBle.emparejar();
      actualizar({ dispositivoId: impresoraBle.id, dispositivoNombre: impresoraBle.nombre });
      mostrar(`Impresora conectada: ${impresoraBle.nombre ?? "sin nombre"}.`, "success");
    } catch (e) {
      mostrar(e instanceof Error ? e.message : "No se pudo emparejar la impresora.", "danger");
    }
  }

  const campo = "mb-1 block text-sm font-medium";

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="adaptador" className={campo}>Método de impresión</label>
        <select
          id="adaptador" className="form-control" value={ajustes.adaptador}
          onChange={(e) => actualizar({ adaptador: e.target.value as TipoAdaptador })}
        >
          <option value="ble">Bluetooth BLE directo (Chrome/Edge)</option>
          <option value="html">Impresión del sistema (window.print)</option>
          <option value="rawbt">RawBT (Android, Bluetooth clásico)</option>
        </select>
      </div>

      {esBle && (
        <div className="rounded border border-gray-200 p-3">
          <p className="mb-2 text-sm">
            Estado: <strong>{ETIQUETA_ESTADO[estado]}</strong>
            {ajustes.dispositivoNombre && <> · Impresora: <strong>{ajustes.dispositivoNombre}</strong></>}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={emparejar} disabled={!ImpresoraBle.soportado() || estado === "conectando"}>
              {ajustes.dispositivoNombre ? "Emparejar otra impresora" : "Emparejar impresora"}
            </Button>
            {estado === "conectada" && (
              <Button variante="outline" onClick={() => impresoraBle.desconectar()}>Desconectar</Button>
            )}
          </div>
          {!ImpresoraBle.soportado() && (
            <p className="mt-2 text-sm text-danger">
              Web Bluetooth solo funciona en Chrome o Edge (Android y escritorio) sobre HTTPS. En iPhone/iPad
              usa «Impresión del sistema» o RawBT.
            </p>
          )}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <label htmlFor="perfil" className={campo}>Perfil de impresora</label>
          <select
            id="perfil" className="form-control" value={ajustes.perfil}
            onChange={(e) => {
              const perfil = e.target.value as PerfilImpresora;
              const base = ajustesPorPerfil(perfil);
              actualizar({ perfil, columnas: base.columnas, paginaCodigos: base.paginaCodigos, cortarPapel: base.cortarPapel });
            }}
          >
            {Object.entries(PERFILES).map(([clave, p]) => (
              <option key={clave} value={clave}>{p.nombre}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="columnas" className={campo}>Ancho en columnas (20–80)</label>
          <input
            id="columnas" type="number" min={20} max={80} className="form-control" value={ajustes.columnas}
            onChange={(e) => actualizar({ columnas: Number(e.target.value) })}
          />
          <p className="mt-1 text-xs text-gray-500">32 para 58 mm; 42 o 48 para 80 mm.</p>
        </div>
        <div className="md:col-span-2">
          <label htmlFor="paginaCodigos" className={campo}>Página de códigos</label>
          <select
            id="paginaCodigos" className="form-control" value={ajustes.paginaCodigos}
            onChange={(e) => actualizar({ paginaCodigos: e.target.value as PaginaCodigos })}
          >
            {PAGINAS.map((p) => <option key={p.valor} value={p.valor}>{p.texto}</option>)}
          </select>
          <p className="mt-1 text-xs text-gray-500">
            Si las tildes o la ñ salen mal en el papel, prueba otra página: varía según el modelo.
          </p>
        </div>
        {esBle && (
          <>
            <div>
              <label htmlFor="chunk" className={campo}>Tamaño de fragmento BLE (20–180 bytes)</label>
              <input
                id="chunk" type="number" min={20} max={180} className="form-control" value={ajustes.chunk}
                onChange={(e) => actualizar({ chunk: Number(e.target.value) })}
              />
            </div>
            <div>
              <label htmlFor="pausa" className={campo}>Pausa entre fragmentos (ms)</label>
              <input
                id="pausa" type="number" min={0} max={500} className="form-control" value={ajustes.pausaMs}
                onChange={(e) => actualizar({ pausaMs: Number(e.target.value) })}
              />
            </div>
          </>
        )}
        <div>
          <label htmlFor="lineas" className={campo}>Líneas finales (0–30)</label>
          <input
            id="lineas" type="number" min={0} max={30} className="form-control" value={ajustes.lineasFinales}
            onChange={(e) => actualizar({ lineasFinales: Number(e.target.value) })}
          />
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox" checked={ajustes.cortarPapel}
              onChange={(e) => actualizar({ cortarPapel: e.target.checked })}
            />
            Cortar papel al final
          </label>
        </div>
      </div>

      <Button variante="success" disabled={imprimiendo} onClick={imprimirPrueba}>
        {imprimiendo ? "Imprimiendo…" : "Probar impresora"}
      </Button>
    </div>
  );
}
