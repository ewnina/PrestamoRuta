"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { EstadoFormulario } from "./actions";

type Accion = (prev: EstadoFormulario, formData: FormData) => Promise<EstadoFormulario>;

interface Campo {
  nombre: string;
  etiqueta: string;
  requerido?: boolean;
  ancho?: "completo";
  placeholder?: string;
}

const CAMPOS_DATOS: Campo[] = [
  { nombre: "nombre", etiqueta: "Nombre", requerido: true, ancho: "completo" },
  { nombre: "cedula", etiqueta: "Cédula", placeholder: "000-0000000-0" },
  { nombre: "estadoCivil", etiqueta: "Estado civil" },
  { nombre: "telefono1", etiqueta: "Teléfono 1" },
  { nombre: "telefono2", etiqueta: "Teléfono 2" },
  { nombre: "direccion", etiqueta: "Dirección", ancho: "completo" },
  { nombre: "dondeTrabaja", etiqueta: "Dónde trabaja" },
  { nombre: "proximoA", etiqueta: "Próximo a" },
];

const CAMPOS_VEHICULO: Campo[] = [
  { nombre: "vehiculoTipo", etiqueta: "Tipo" },
  { nombre: "vehiculoMarca", etiqueta: "Marca" },
  { nombre: "vehiculoModelo", etiqueta: "Modelo" },
  { nombre: "vehiculoColor", etiqueta: "Color" },
  { nombre: "vehiculoAnio", etiqueta: "Año" },
  { nombre: "vehiculoChasis", etiqueta: "Chasis" },
  { nombre: "vehiculoPlaca", etiqueta: "Placa y registro" },
  { nombre: "vehiculoMatricula", etiqueta: "Matrícula" },
  { nombre: "referencia1", etiqueta: "Referencia 1" },
  { nombre: "telefonoRef1", etiqueta: "Teléfono referencia 1" },
  { nombre: "referencia2", etiqueta: "Referencia 2" },
  { nombre: "telefonoRef2", etiqueta: "Teléfono referencia 2" },
];

const PESTANAS = [
  { id: "datos", titulo: "Datos del cliente", campos: CAMPOS_DATOS },
  { id: "vehiculo", titulo: "Vehículo en garantía", campos: CAMPOS_VEHICULO },
] as const;

export function FormularioCliente({
  accion,
  inicial = {},
}: {
  accion: Accion;
  inicial?: Record<string, string>;
}) {
  const [estado, enviar, pendiente] = useActionState<EstadoFormulario, FormData>(accion, {});
  const [activa, setActiva] = useState<(typeof PESTANAS)[number]["id"]>("datos");
  const valores = estado.valores ?? inicial;
  const errores = estado.errores ?? {};

  const pestanaConError = PESTANAS.find((p) => p.campos.some((c) => errores[c.nombre]))?.id;

  return (
    <form action={enviar} noValidate>
      <div role="tablist" aria-label="Secciones del cliente" className="mb-4 flex border-b border-gray-300">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            id={`tab-${p.id}`}
            aria-selected={activa === p.id}
            aria-controls={`panel-${p.id}`}
            onClick={() => setActiva(p.id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              activa === p.id ? "border-primary text-primary" : "border-transparent text-gray-600"
            }`}
          >
            {p.titulo}
            {pestanaConError === p.id && activa !== p.id && (
              <span className="ml-1 text-danger" aria-label="con errores">
                ●
              </span>
            )}
          </button>
        ))}
      </div>

      {PESTANAS.map((p) => (
        <div
          key={p.id}
          role="tabpanel"
          id={`panel-${p.id}`}
          aria-labelledby={`tab-${p.id}`}
          hidden={activa !== p.id}
          className="grid gap-4 md:grid-cols-2"
        >
          {p.campos.map((c) => (
            <div key={c.nombre} className={c.ancho === "completo" ? "md:col-span-2" : ""}>
              <label htmlFor={c.nombre} className="mb-1 block text-sm font-medium">
                {c.etiqueta}
                {c.requerido && <span className="text-danger"> *</span>}
              </label>
              <input
                id={c.nombre}
                name={c.nombre}
                defaultValue={valores[c.nombre] ?? ""}
                placeholder={c.placeholder}
                aria-invalid={errores[c.nombre] ? true : undefined}
                aria-describedby={errores[c.nombre] ? `${c.nombre}-error` : undefined}
                className="form-control"
              />
              {errores[c.nombre] && (
                <p id={`${c.nombre}-error`} role="alert" className="mt-1 text-sm text-danger">
                  {errores[c.nombre]}
                </p>
              )}
            </div>
          ))}
        </div>
      ))}

      {estado.error && (
        <p role="alert" className="mt-4 text-sm text-danger">
          {estado.error}
        </p>
      )}

      <div className="mt-6 flex gap-2">
        <Button type="submit" disabled={pendiente}>
          {pendiente ? "Guardando…" : "Guardar"}
        </Button>
        <Link
          href="/clientes"
          className="inline-flex h-8 items-center rounded border border-gray-400 bg-white px-3 text-sm hover:bg-gray-100"
        >
          Cancelar
        </Link>
      </div>
    </form>
  );
}
