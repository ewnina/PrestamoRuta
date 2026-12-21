"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import { formatearMonto, pesosACentavos } from "@/lib/formato";
import { calcularCuota } from "@/lib/negocio/dinero";
import type { EstadoPrestamo } from "./actions";
import { SelectorCliente } from "./SelectorCliente";

type Accion = (prev: EstadoPrestamo, formData: FormData) => Promise<EstadoPrestamo>;

interface Props {
  accion: Accion;
  idOperacion: string;
  hoy: string;
  /** Con cuotas o pagos solo se puede cambiar el cliente. */
  bloqueado?: boolean;
  inicial?: { clienteId: string; clienteNombre: string; fecha: string; monto: string; interes: string };
}

export function FormularioPrestamo({ accion, idOperacion, hoy, bloqueado = false, inicial }: Props) {
  const [estado, enviar, pendiente] = useActionState<EstadoPrestamo, FormData>(accion, {});
  const v = estado.valores;
  const e = estado.errores ?? {};
  const [monto, setMonto] = useState(v?.monto ?? inicial?.monto ?? "");
  const [interes, setInteres] = useState(v?.interes ?? inicial?.interes ?? "");

  const centavos = pesosACentavos(monto);
  const tasa = Number(interes);
  const cuotaVista =
    centavos !== null && centavos > 0 && interes.trim() !== "" && Number.isFinite(tasa) && tasa >= 0 && tasa <= 100
      ? calcularCuota(centavos, tasa)
      : null;

  const clienteInicial = v?.clienteId
    ? { id: v.clienteId, nombre: inicial?.clienteNombre ?? "" }
    : inicial
      ? { id: inicial.clienteId, nombre: inicial.clienteNombre }
      : null;

  return (
    <form action={enviar} noValidate className="grid gap-4 md:grid-cols-2">
      <input type="hidden" name="idOperacion" value={idOperacion} />
      <div className="md:col-span-2">
        <SelectorCliente inicial={clienteInicial} error={e.clienteId} />
      </div>

      <div>
        <label htmlFor="fecha" className="mb-1 block text-sm font-medium">
          Fecha <span className="text-danger">*</span>
        </label>
        <input
          id="fecha" name="fecha" type="date" className="form-control"
          defaultValue={v?.fecha ?? inicial?.fecha ?? hoy} readOnly={bloqueado}
          aria-invalid={e.fecha ? true : undefined}
        />
        {e.fecha && <p role="alert" className="mt-1 text-sm text-danger">{e.fecha}</p>}
      </div>

      <div>
        <label htmlFor="monto" className="mb-1 block text-sm font-medium">
          Monto (RD$) <span className="text-danger">*</span>
        </label>
        <input
          id="monto" name="monto" inputMode="decimal" className="form-control" value={monto}
          onChange={(ev) => setMonto(ev.target.value)} readOnly={bloqueado}
          aria-invalid={e.monto ? true : undefined}
        />
        {e.monto && <p role="alert" className="mt-1 text-sm text-danger">{e.monto}</p>}
      </div>

      <div>
        <label htmlFor="interes" className="mb-1 block text-sm font-medium">
          Interés mensual (%) <span className="text-danger">*</span>
        </label>
        <input
          id="interes" name="interes" inputMode="decimal" className="form-control" value={interes}
          onChange={(ev) => setInteres(ev.target.value)} readOnly={bloqueado}
          aria-invalid={e.interes ? true : undefined}
        />
        {e.interes && <p role="alert" className="mt-1 text-sm text-danger">{e.interes}</p>}
      </div>

      <div>
        <p className="mb-1 text-sm font-medium">Cuota mensual</p>
        <p className="flex h-[30px] items-center text-lg font-semibold" aria-live="polite">
          {cuotaVista === null ? "—" : formatearMonto(cuotaVista)}
        </p>
      </div>

      {bloqueado && (
        <p className="md:col-span-2 text-sm text-gray-600">
          Este préstamo ya tiene cuotas o pagos: solo se puede cambiar el cliente.
        </p>
      )}
      {estado.error && (
        <p role="alert" className="md:col-span-2 text-sm text-danger">{estado.error}</p>
      )}

      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar"}</Button>
        <Link href="/prestamos" className="inline-flex h-8 items-center rounded border border-gray-400 bg-white px-3 text-sm hover:bg-gray-100">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
