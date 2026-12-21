"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ClienteOpcion } from "@/lib/clientes/consultas";
import { buscarClientesAction } from "./actions";

interface Props {
  inicial?: { id: string; nombre: string } | null;
  error?: string;
}

/** Autocompletado con lupa: búsqueda remota con debounce de 300 ms. */
export function SelectorCliente({ inicial = null, error }: Props) {
  const idLista = useId();
  const [seleccion, setSeleccion] = useState(inicial);
  const [texto, setTexto] = useState(inicial?.nombre ?? "");
  const [opciones, setOpciones] = useState<ClienteOpcion[]>([]);
  const [abierto, setAbierto] = useState(false);
  const [buscando, setBuscando] = useState(false);
  const solicitud = useRef(0);

  useEffect(() => {
    if (seleccion || texto.trim().length < 2) return;
    const actual = ++solicitud.current;
    const temporizador = setTimeout(async () => {
      setBuscando(true);
      try {
        const r = await buscarClientesAction(texto);
        if (actual === solicitud.current) {
          setOpciones(r);
          setAbierto(true);
        }
      } finally {
        if (actual === solicitud.current) setBuscando(false);
      }
    }, 300);
    return () => clearTimeout(temporizador);
  }, [texto, seleccion]);

  function elegir(o: ClienteOpcion) {
    setSeleccion({ id: o.id, nombre: o.nombre });
    setTexto(o.nombre);
    setAbierto(false);
  }

  function limpiar() {
    solicitud.current++;
    setSeleccion(null);
    setTexto("");
    setOpciones([]);
    setAbierto(false);
  }

  return (
    <div className="relative">
      <label htmlFor="cliente-buscar" className="mb-1 block text-sm font-medium">
        Cliente <span className="text-danger">*</span>
      </label>
      <input type="hidden" name="clienteId" value={seleccion?.id ?? ""} />
      <div className="flex gap-1">
        <div className="relative flex-1">
          <input
            id="cliente-buscar"
            role="combobox"
            aria-expanded={abierto}
            aria-controls={idLista}
            aria-autocomplete="list"
            aria-invalid={error ? true : undefined}
            autoComplete="off"
            value={texto}
            readOnly={!!seleccion}
            placeholder="Escribe al menos 2 letras del nombre o la cédula"
            onChange={(e) => setTexto(e.target.value)}
            className="form-control pr-8"
          />
          <span aria-hidden className="pointer-events-none absolute right-2 top-1 text-gray-500">
            {buscando ? "…" : "🔍"}
          </span>
        </div>
        {seleccion && (
          <button type="button" onClick={limpiar} className="rounded border border-gray-300 px-2 text-sm hover:bg-gray-100">
            Cambiar
          </button>
        )}
      </div>
      {abierto && !seleccion && (
        <ul
          id={idLista}
          role="listbox"
          className="absolute z-10 mt-1 max-h-60 w-full overflow-auto rounded border border-gray-300 bg-white shadow"
        >
          {opciones.length === 0 ? (
            <li className="px-3 py-2 text-sm text-gray-500">Sin resultados</li>
          ) : (
            opciones.map((o) => (
              <li key={o.id} role="option" aria-selected={false}>
                <button
                  type="button"
                  onClick={() => elegir(o)}
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-100"
                >
                  {o.nombre}
                  {o.cedula && <span className="ml-2 text-gray-500">{o.cedula}</span>}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
