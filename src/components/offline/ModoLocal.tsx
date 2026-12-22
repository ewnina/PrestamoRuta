"use client";

import { useState, useSyncExternalStore } from "react";
import { BotonRecibo } from "@/components/impresion/BotonRecibo";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Modal } from "@/components/ui/Modal";
import { Celda, Fila, Table } from "@/components/ui/Table";
import { useToast } from "@/components/ui/Toast";
import { normalizarTexto } from "@/lib/clientes/validacion";
import { formatearFecha, formatearMonto, pesosACentavos } from "@/lib/formato";
import { hoyRD } from "@/lib/negocio/hoy";
import { descartarAviso, descartarOperacion, editarMontoOperacion, registrarPagoOffline, reintentarOperacion } from "@/lib/offline/acciones";
import { obtenerDb } from "@/lib/offline/db";
import { alEncolarOperacion, leerEstado, leerEstadoServidor, sincronizarAhora, suscribirEstado } from "@/lib/offline/gestorSync";
import { reciboDePago, type ConfiguracionLocal } from "@/lib/offline/leerLocal";
import type { EstadoOperacion, OperacionOutbox } from "@/lib/offline/tipos";
import { previsualizarPago, type CarteraLocalItem } from "@/lib/offline/vistaLocal";
import { useDatosLocales } from "./useDatosLocales";

const ETIQUETA_ESTADO: Record<EstadoOperacion, { texto: string; color: "info" | "warning" | "danger" | "secondary" }> = {
  pendiente: { texto: "Pendiente", color: "info" },
  enviando: { texto: "Enviando", color: "secondary" },
  error: { texto: "Error", color: "danger" },
  conflicto: { texto: "Conflicto", color: "warning" },
};

function descripcion(op: OperacionOutbox, cartera: CarteraLocalItem[]): string {
  const f = cartera.find((c) => c.id === op.payload.prestamoId);
  const quien = f ? `${f.clienteNombre} (préstamo ${f.numero ?? "pendiente"})` : "préstamo desconocido";
  return op.tipo === "registrarPago"
    ? `Pago de ${formatearMonto(op.payload.monto)} del ${formatearFecha(op.payload.fecha)} · ${quien}`
    : `Actualizar cuotas · ${quien}`;
}

export function ModoLocal() {
  const { datos, cargando } = useDatosLocales();
  const estado = useSyncExternalStore(suscribirEstado, leerEstado, leerEstadoServidor);
  const [q, setQ] = useState("");
  const [seleccion, setSeleccion] = useState<string | null>(null);

  const conflictos = datos.operaciones.filter((o) => o.estado === "conflicto" || o.estado === "error").length;
  const termino = normalizarTexto(q);
  const filtrada = datos.cartera
    .filter((f) => f.resumen.estado !== "Saldado")
    .filter((f) => !termino || normalizarTexto(f.clienteNombre).includes(termino) || String(f.numero ?? "") === termino)
    .sort((a, b) => a.clienteNombre.localeCompare(b.clienteNombre, "es"))
    .slice(0, 25);
  const elegida = datos.cartera.find((f) => f.id === seleccion) ?? null;

  if (cargando) return <p className="text-sm text-gray-500">Cargando datos locales…</p>;

  return (
    <div className="space-y-4">
      <Card
        titulo="Sincronización"
        acciones={
          <Button variante="secondary" disabled={!estado.enLinea || estado.sincronizando} onClick={() => void sincronizarAhora(true)}>
            {estado.sincronizando ? "Sincronizando…" : "Sincronizar ahora"}
          </Button>
        }
      >
        <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <div><dt className="text-gray-500">Conexión</dt><dd className="font-semibold">{estado.enLinea ? "En línea" : "Sin conexión"}</dd></div>
          <div><dt className="text-gray-500">Pendientes de enviar</dt><dd className="font-semibold">{datos.operaciones.length}</dd></div>
          <div><dt className="text-gray-500">Con conflicto o error</dt><dd className="font-semibold">{conflictos}</dd></div>
          <div>
            <dt className="text-gray-500">Última sincronización</dt>
            <dd className="font-semibold">{datos.ultimaSync ? new Date(datos.ultimaSync).toLocaleString("es-DO") : "Nunca"}</dd>
          </div>
        </dl>
        {estado.error === "auth" && (
          <p role="alert" className="mt-3 text-sm text-danger">Tu sesión caducó. Conéctate a internet e inicia sesión de nuevo; tus operaciones pendientes se conservan.</p>
        )}
        {!datos.hayDatos && (
          <p className="mt-3 text-sm text-gray-600">
            Aún no hay datos en este dispositivo. Conéctate a internet una vez para descargarlos.
          </p>
        )}
      </Card>

      <AvisosRecibo datos={datos} />
      <Operaciones datos={datos} />

      <Card titulo="Registrar pago">
        <label htmlFor="buscar-local" className="mb-1 block text-sm font-medium">Buscar préstamo (cliente o número)</label>
        <input id="buscar-local" value={q} onChange={(e) => setQ(e.target.value)} className="form-control max-w-sm" placeholder="Cliente o número" />
        <div className="mt-3">
          <Table
            columnas={[
              { clave: "n", titulo: "#" },
              { clave: "c", titulo: "Cliente" },
              { clave: "s", titulo: "Saldo capital", className: "text-right" },
              { clave: "i", titulo: "Interés pendiente", className: "text-right" },
              { clave: "p", titulo: "" },
              { clave: "a", titulo: "", className: "text-right" },
            ]}
            vacio={datos.hayDatos ? "No hay préstamos que coincidan." : "Sin datos locales."}
          >
            {filtrada.map((f) => (
              <Fila key={f.id}>
                <Celda>{f.numero ?? "Pendiente"}</Celda>
                <Celda>{f.clienteNombre}</Celda>
                <Celda className="text-right">{formatearMonto(f.resumen.saldoCapital)}</Celda>
                <Celda className="text-right">{formatearMonto(f.resumen.interesPendiente)}</Celda>
                <Celda>{f.pendientes > 0 && <Badge color="warning">{f.pendientes} sin sincronizar</Badge>}</Celda>
                <Celda className="text-right">
                  <button type="button" onClick={() => setSeleccion(f.id)} className="text-primary hover:underline">Registrar pago</button>
                </Celda>
              </Fila>
            ))}
          </Table>
        </div>
      </Card>

      {elegida && <PanelPago key={elegida.id} item={elegida} configuracion={datos.configuracion} onCerrar={() => setSeleccion(null)} />}
    </div>
  );
}

function AvisosRecibo({ datos }: { datos: ReturnType<typeof useDatosLocales>["datos"] }) {
  const { mostrar } = useToast();
  if (datos.avisos.length === 0) return null;
  return (
    <Card titulo="Recibos que difieren de los saldos definitivos">
      <p className="mb-3 text-sm text-gray-700">
        El recibo impreso sin conexión no coincide con lo que quedó definitivo en el servidor. Reimprime el recibo corregido.
      </p>
      <ul className="space-y-2">
        {datos.avisos.map((a) => {
          const f = datos.cartera.find((c) => c.id === a.prestamoId);
          const pago = f?.pagos.find((p) => p.idOperacion === a.idOperacion);
          return (
            <li key={a.idOperacion} className="flex flex-wrap items-center gap-3 rounded border border-warning bg-yellow-50 p-3 text-sm">
              <span className="flex-1">
                {f?.clienteNombre ?? "Cliente"}: impreso {formatearMonto(a.impreso.montoCapital)} a capital, definitivo {formatearMonto(a.definitivo.montoCapital)}.
              </span>
              {f && pago && <BotonRecibo datos={reciboDePago(datos.configuracion, f, pago)} etiqueta="Reimprimir recibo corregido" />}
              <Button
                variante="outline"
                onClick={async () => {
                  await descartarAviso(obtenerDb(), a.idOperacion);
                  mostrar("Aviso descartado.", "info");
                }}
              >
                Descartar aviso
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Operaciones({ datos }: { datos: ReturnType<typeof useDatosLocales>["datos"] }) {
  const { mostrar } = useToast();
  const [editando, setEditando] = useState<OperacionOutbox | null>(null);
  const [aDescartar, setADescartar] = useState<OperacionOutbox | null>(null);

  return (
    <Card titulo="Pendientes y conflictos">
      <Table
        columnas={[
          { clave: "op", titulo: "Operación" },
          { clave: "es", titulo: "Estado" },
          { clave: "mo", titulo: "Detalle" },
          { clave: "ac", titulo: "", className: "text-right" },
        ]}
        vacio="No hay operaciones pendientes."
      >
        {datos.operaciones.map((op) => {
          const e = ETIQUETA_ESTADO[op.estado];
          return (
            <Fila key={op.idOperacion}>
              <Celda>{descripcion(op, datos.cartera)}</Celda>
              <Celda><Badge color={e.color}>{e.texto}</Badge></Celda>
              <Celda className="text-sm text-gray-600">{op.ultimoError ?? (op.estado === "pendiente" ? "Se enviará al sincronizar." : "")}</Celda>
              <Celda className="text-right">
                <div className="flex flex-wrap justify-end gap-3">
                  {(op.estado === "conflicto" || op.estado === "error") && (
                    <button type="button" className="text-primary hover:underline" onClick={async () => {
                      await reintentarOperacion(obtenerDb(), op.idOperacion);
                      alEncolarOperacion();
                      mostrar("Operación reencolada.", "info");
                    }}>Reintentar</button>
                  )}
                  {op.tipo === "registrarPago" && op.estado !== "enviando" && (
                    <button type="button" className="text-primary hover:underline" onClick={() => setEditando(op)}>Editar monto</button>
                  )}
                  <button type="button" className="text-danger hover:underline" onClick={() => setADescartar(op)}>Descartar</button>
                </div>
              </Celda>
            </Fila>
          );
        })}
      </Table>

      <Modal
        abierto={aDescartar !== null}
        titulo="Descartar operación"
        onCerrar={() => setADescartar(null)}
        pie={
          <>
            <Button variante="outline" onClick={() => setADescartar(null)}>Cancelar</Button>
            <Button variante="danger" onClick={async () => {
              if (aDescartar) await descartarOperacion(obtenerDb(), aDescartar.idOperacion);
              setADescartar(null);
              mostrar("Operación descartada.", "success");
            }}>Descartar</Button>
          </>
        }
      >
        <p className="text-sm">
          {aDescartar && descripcion(aDescartar, datos.cartera)}. Esta operación <strong>no se enviará</strong> al servidor y no se podrá recuperar.
        </p>
      </Modal>

      {editando && editando.tipo === "registrarPago" && (
        <EditarMonto key={editando.idOperacion} op={editando} datos={datos} onCerrar={() => setEditando(null)} />
      )}
    </Card>
  );
}

function EditarMonto({ op, datos, onCerrar }: { op: Extract<OperacionOutbox, { tipo: "registrarPago" }>; datos: ReturnType<typeof useDatosLocales>["datos"]; onCerrar: () => void }) {
  const { mostrar } = useToast();
  const [monto, setMonto] = useState((op.payload.monto / 100).toFixed(2));
  const item = datos.cartera.find((c) => c.id === op.payload.prestamoId);
  const centavos = pesosACentavos(monto);

  const vista =
    item && centavos !== null && centavos > 0
      ? previsualizarPago(
          { prestamo: item.prestamo, cuotas: item.base.cuotas, pagos: item.base.pagos, pendientes: item.opsPendientes.filter((o) => o.idOperacion !== op.idOperacion), hoy: hoyRD() },
          { fecha: op.payload.fecha, monto: centavos },
        )
      : null;

  return (
    <Modal
      abierto
      titulo="Editar monto del pago"
      onCerrar={onCerrar}
      pie={
        <>
          <Button variante="outline" onClick={onCerrar}>Cancelar</Button>
          <Button
            disabled={!vista || "error" in vista}
            onClick={async () => {
              if (!vista || "error" in vista || centavos === null) return;
              await editarMontoOperacion(obtenerDb(), op.idOperacion, { ...op.payload, monto: centavos, reparto: vista.reparto });
              alEncolarOperacion();
              mostrar("Pago actualizado y reencolado.", "success");
              onCerrar();
            }}
          >
            Guardar y reintentar
          </Button>
        </>
      }
    >
      <p className="mb-2 text-sm text-gray-600">{item ? descripcion(op, datos.cartera) : ""}</p>
      {op.ultimoError && <p className="mb-2 text-sm text-danger">{op.ultimoError}</p>}
      <label htmlFor="nuevo-monto" className="mb-1 block text-sm font-medium">Nuevo monto (RD$)</label>
      <input id="nuevo-monto" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} className="form-control" />
      {vista && "error" in vista && <p role="alert" className="mt-2 text-sm text-danger">{vista.error}</p>}
      {vista && "reparto" in vista && (
        <p className="mt-2 text-sm">
          A interés {formatearMonto(vista.reparto.montoInteres)} · a capital {formatearMonto(vista.reparto.montoCapital)} · saldo después {formatearMonto(vista.reparto.saldoCapitalDespues)}
        </p>
      )}
    </Modal>
  );
}

function PanelPago({ item, configuracion, onCerrar }: { item: CarteraLocalItem; configuracion: ConfiguracionLocal | null; onCerrar: () => void }) {
  const { mostrar } = useToast();
  const [fecha, setFecha] = useState(hoyRD);
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [ultimo, setUltimo] = useState<string | null>(null);
  const centavos = pesosACentavos(monto);

  const vista =
    centavos !== null && centavos > 0 && /^\d{4}-\d{2}-\d{2}$/.test(fecha)
      ? previsualizarPago(
          { prestamo: item.prestamo, cuotas: item.base.cuotas, pagos: item.base.pagos, pendientes: item.opsPendientes, hoy: hoyRD() },
          { fecha, monto: centavos },
        )
      : null;

  async function registrar() {
    if (!vista || "error" in vista || centavos === null) return;
    setGuardando(true);
    try {
      const idOperacion = await registrarPagoOffline(obtenerDb(), {
        prestamoId: item.id, fecha, monto: centavos, nota: nota.trim() || null, reparto: vista.reparto,
      });
      setUltimo(idOperacion);
      setMonto("");
      setNota("");
      mostrar("Pago guardado. Se enviará al servidor en cuanto haya conexión.", "success");
      alEncolarOperacion();
    } finally {
      setGuardando(false);
    }
  }

  const pagoPendiente = ultimo ? item.pagos.find((p) => p.idOperacion === ultimo) : undefined;

  return (
    <Card titulo={`Pago · ${item.clienteNombre} (préstamo ${item.numero ?? "pendiente"})`} acciones={<Button variante="outline" onClick={onCerrar}>Cerrar</Button>}>
      <dl className="mb-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
        <div><dt className="text-gray-500">Saldo capital</dt><dd className="font-semibold">{formatearMonto(item.resumen.saldoCapital)}</dd></div>
        <div><dt className="text-gray-500">Interés pendiente</dt><dd className="font-semibold">{formatearMonto(item.resumen.interesPendiente)}</dd></div>
        <div><dt className="text-gray-500">Meses de atraso</dt><dd className="font-semibold">{item.resumen.mesesAtraso}</dd></div>
        <div><dt className="text-gray-500">Etapa</dt><dd className="font-semibold">{item.resumen.etapa}</dd></div>
      </dl>
      {item.inconsistente && (
        <p role="alert" className="mb-3 text-sm text-danger">Los pagos pendientes de este préstamo ya no cuadran con el servidor. Revísalos en «Pendientes y conflictos».</p>
      )}

      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label htmlFor="l-fecha" className="mb-1 block text-sm font-medium">Fecha</label>
          <input id="l-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="form-control" />
        </div>
        <div>
          <label htmlFor="l-monto" className="mb-1 block text-sm font-medium">Monto (RD$)</label>
          <input id="l-monto" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} className="form-control" />
        </div>
        <div>
          <label htmlFor="l-nota" className="mb-1 block text-sm font-medium">Nota</label>
          <input id="l-nota" maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} className="form-control" />
        </div>
      </div>

      <div className="mt-3" aria-live="polite">
        {vista && "error" in vista && <p role="alert" className="text-sm text-danger">{vista.error}</p>}
        {vista && "reparto" in vista && (
          <p className="rounded bg-gray-50 p-3 text-sm">
            A interés <strong>{formatearMonto(vista.reparto.montoInteres)}</strong> · a capital <strong>{formatearMonto(vista.reparto.montoCapital)}</strong> ·
            saldo capital después <strong>{formatearMonto(vista.reparto.saldoCapitalDespues)}</strong> · interés pendiente después <strong>{formatearMonto(vista.reparto.interesPendienteDespues)}</strong>
          </p>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variante="success" disabled={guardando || !vista || "error" in vista} onClick={registrar}>
          {guardando ? "Guardando…" : "Registrar pago"}
        </Button>
        {pagoPendiente && <BotonRecibo datos={reciboDePago(configuracion, item, pagoPendiente)} etiqueta="Imprimir recibo" />}
      </div>

      {item.pagos.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-sm font-semibold">Pagos del préstamo</h3>
          <Table
            columnas={[
              { clave: "f", titulo: "Fecha" },
              { clave: "m", titulo: "Monto", className: "text-right" },
              { clave: "s", titulo: "Saldo capital", className: "text-right" },
              { clave: "e", titulo: "" },
              { clave: "r", titulo: "", className: "text-right" },
            ]}
          >
            {item.pagos.map((p) => (
              <Fila key={p.id}>
                <Celda>{formatearFecha(p.fecha)}</Celda>
                <Celda className="text-right">{formatearMonto(p.monto)}</Celda>
                <Celda className="text-right">{formatearMonto(p.saldoCapitalDespues)}</Celda>
                <Celda>{p.pendiente && <Badge color="warning">Pendiente de sincronizar</Badge>}</Celda>
                <Celda className="text-right"><BotonRecibo datos={reciboDePago(configuracion, item, p)} enlace /></Celda>
              </Fila>
            ))}
          </Table>
        </div>
      )}
    </Card>
  );
}
