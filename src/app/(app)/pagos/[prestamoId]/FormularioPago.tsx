"use client";

import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { BotonRecibo } from "@/components/impresion/BotonRecibo";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { formatearMonto, pesosACentavos } from "@/lib/formato";
import { aplicarPagos } from "@/lib/negocio/aplicarPagos";
import { generarCuotas } from "@/lib/negocio/generarCuotas";
import { numeroDeRecibo, type DatosRecibo } from "@/lib/impresion/recibo";
import { registrarPagoOffline } from "@/lib/offline/acciones";
import { obtenerDb } from "@/lib/offline/db";
import { alEncolarOperacion } from "@/lib/offline/gestorSync";
import { hoyRD } from "@/lib/negocio/hoy";
import { PagoInvalidoError, type CuotaNegocio, type PrestamoNegocio } from "@/lib/negocio/tipos";
import { registrarPagoAction } from "../actions";

interface Props {
  prestamoId: string;
  prestamo: PrestamoNegocio;
  cuotas: CuotaNegocio[];
  pagos: { id: string; fecha: string; monto: number }[];
  hoy: string;
  reciboBase: Pick<DatosRecibo, "empresa" | "monedaSimbolo" | "clienteNombre" | "numeroPrestamo">;
}

export function FormularioPago({ prestamoId, prestamo, cuotas, pagos, hoy, reciboBase }: Props) {
  const [fecha, setFecha] = useState(hoy);
  const [monto, setMonto] = useState("");
  const [nota, setNota] = useState("");
  const [confirmando, setConfirmando] = useState(false);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [registrado, setRegistrado] = useState<DatosRecibo | null>(null);
  const [pendiente, iniciar] = useTransition();
  const idOperacion = useRef<string | null>(null);
  const { mostrar } = useToast();
  const router = useRouter();

  const centavos = pesosACentavos(monto);

  // Mismo módulo puro que ejecuta el servidor: el reparto mostrado es el que se aplicará.
  const vista = useMemo(() => {
    if (centavos === null || centavos <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
    try {
      const hasta = fecha > hoyRD() ? fecha : hoyRD();
      const todas = [...cuotas, ...generarCuotas(prestamo, cuotas, pagos, hasta)];
      const { pagos: aplicados } = aplicarPagos(prestamo, todas, [
        ...pagos,
        { id: "__nuevo__", fecha, monto: centavos },
      ]);
      return { reparto: aplicados.find((p) => p.id === "__nuevo__")!, error: null };
    } catch (e) {
      if (e instanceof PagoInvalidoError) {
        return {
          reparto: null,
          error: e.adeudado === undefined ? e.message : `${e.message} Adeudado: ${formatearMonto(e.adeudado)}.`,
        };
      }
      throw e;
    }
  }, [centavos, fecha, prestamo, cuotas, pagos]);

  function confirmar() {
    if (centavos === null || !vista?.reparto) return;
    const reparto = vista.reparto;
    const notaPago = nota.trim();
    idOperacion.current ??= crypto.randomUUID();
    const operacion = idOperacion.current;
    setErrorServidor(null);
    iniciar(async () => {
      let r: { error?: string; pagoId?: string };
      let pendienteSync = false;
      try {
        r = await registrarPagoAction({
          prestamoId, fecha, montoCentavos: centavos, nota, idOperacion: operacion,
        });
      } catch {
        // Sin conexión (o el servidor no respondió): se guarda en el outbox con la MISMA idOperacion,
        // así que si el servidor sí lo había recibido, el reenvío no duplica el pago.
        await registrarPagoOffline(obtenerDb(), {
          prestamoId, fecha, monto: centavos, nota: notaPago || null, reparto: reparto,
        }, operacion);
        alEncolarOperacion();
        pendienteSync = true;
        r = {};
      }
      if (r.error) {
        setErrorServidor(r.error);
        return;
      }
      idOperacion.current = null;
      // El recibo sale con el reparto calculado aquí; el servidor es la autoridad y usa el mismo módulo.
      setRegistrado({
        ...reciboBase,
        numeroRecibo: numeroDeRecibo(operacion),
        fecha,
        monto: centavos,
        montoInteres: reparto.montoInteres,
        montoCapital: reparto.montoCapital,
        saldoCapitalDespues: reparto.saldoCapitalDespues,
        interesPendienteDespues: reparto.interesPendienteDespues,
        nota: notaPago || null,
        pendienteSincronizar: pendienteSync,
      });
      setConfirmando(false);
      setMonto("");
      setNota("");
      mostrar(pendienteSync ? "Sin conexión: el pago quedó guardado y se enviará al sincronizar." : "Pago registrado.", pendienteSync ? "info" : "success");
      if (!pendienteSync) router.refresh();
    });
  }

  return (
    <div className="grid gap-4 md:grid-cols-3">
      <div>
        <label htmlFor="fecha" className="mb-1 block text-sm font-medium">Fecha</label>
        <input id="fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="form-control" />
      </div>
      <div>
        <label htmlFor="monto" className="mb-1 block text-sm font-medium">Monto (RD$)</label>
        <input
          id="monto" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)}
          className="form-control" aria-invalid={monto !== "" && centavos === null ? true : undefined}
        />
        {monto !== "" && centavos === null && (
          <p role="alert" className="mt-1 text-sm text-danger">Monto inválido (máx. 2 decimales).</p>
        )}
      </div>
      <div>
        <label htmlFor="nota" className="mb-1 block text-sm font-medium">Nota</label>
        <input id="nota" maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} className="form-control" />
      </div>

      <div className="md:col-span-3" aria-live="polite">
        {vista?.error && <p role="alert" className="text-sm text-danger">{vista.error}</p>}
        {vista?.reparto && (
          <dl className="grid grid-cols-2 gap-3 rounded bg-gray-50 p-3 text-sm md:grid-cols-4">
            <div><dt className="text-gray-500">A interés</dt><dd className="font-semibold">{formatearMonto(vista.reparto.montoInteres)}</dd></div>
            <div><dt className="text-gray-500">A capital</dt><dd className="font-semibold">{formatearMonto(vista.reparto.montoCapital)}</dd></div>
            <div><dt className="text-gray-500">Saldo capital después</dt><dd className="font-semibold">{formatearMonto(vista.reparto.saldoCapitalDespues)}</dd></div>
            <div><dt className="text-gray-500">Interés pendiente después</dt><dd className="font-semibold">{formatearMonto(vista.reparto.interesPendienteDespues)}</dd></div>
          </dl>
        )}
      </div>

      {registrado && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded border border-success bg-green-50 p-3 text-sm md:col-span-3">
          <span>Pago registrado correctamente.</span>
          <BotonRecibo datos={registrado} etiqueta="Imprimir recibo" />
        </div>
      )}

      <div className="md:col-span-3">
        <Button variante="success" disabled={!vista?.reparto} onClick={() => setConfirmando(true)}>
          Registrar pago
        </Button>
      </div>

      <Modal
        abierto={confirmando}
        titulo="Confirmar pago"
        onCerrar={() => setConfirmando(false)}
        pie={
          <>
            <Button variante="outline" onClick={() => setConfirmando(false)}>Cancelar</Button>
            <Button variante="success" disabled={pendiente} onClick={confirmar}>
              {pendiente ? "Registrando…" : "Confirmar"}
            </Button>
          </>
        }
      >
        {vista?.reparto && centavos !== null && (
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between"><dt>Monto</dt><dd className="font-semibold">{formatearMonto(centavos)}</dd></div>
            <div className="flex justify-between"><dt>A interés</dt><dd>{formatearMonto(vista.reparto.montoInteres)}</dd></div>
            <div className="flex justify-between"><dt>A capital</dt><dd>{formatearMonto(vista.reparto.montoCapital)}</dd></div>
            <div className="flex justify-between"><dt>Saldo capital después</dt><dd>{formatearMonto(vista.reparto.saldoCapitalDespues)}</dd></div>
            <div className="flex justify-between"><dt>Interés pendiente después</dt><dd>{formatearMonto(vista.reparto.interesPendienteDespues)}</dd></div>
          </dl>
        )}
        {errorServidor && <p role="alert" className="mt-3 text-sm text-danger">{errorServidor}</p>}
      </Modal>
    </div>
  );
}
