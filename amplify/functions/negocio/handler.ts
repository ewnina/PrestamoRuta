import { Amplify } from "aws-amplify";
import { generateClient } from "aws-amplify/data";
import { DynamoDBClient, UpdateItemCommand } from "@aws-sdk/client-dynamodb";
import { getAmplifyDataClientConfig } from "@aws-amplify/backend/function/runtime";
import { env } from "$amplify/env/negocio";
import type { Schema } from "../../data/resource";
import {
  actualizarCuotas,
  crearPrestamoServicio,
  eliminarPagoServicio,
  eliminarPrestamoServicio,
  registrarPagoServicio,
  type CuotaDB,
  type PagoDB,
  type PrestamoDB,
  type Repositorio,
} from "../../../src/lib/negocio/servicio";
import { hoyRD } from "../../../src/lib/negocio/hoy";

const { resourceConfig, libraryOptions } = await getAmplifyDataClientConfig(env);
Amplify.configure(resourceConfig, libraryOptions);
const client = generateClient<Schema>();
const dynamo = new DynamoDBClient({});

// Los mensajes de error de AppSync pueden incluir datos del registro: no se registran ni se propagan.
function fallo(operacion: string, errors?: readonly unknown[]): never {
  if (errors?.length) console.error(`Error de datos en ${operacion}`);
  throw new Error("No se pudo completar la operación en la base de datos.");
}

async function recolectar<T>(
  operacion: string,
  pagina: (token?: string | null) => Promise<{ data: T[]; nextToken?: string | null; errors?: readonly unknown[] }>,
): Promise<T[]> {
  const todos: T[] = [];
  let token: string | null | undefined;
  do {
    const r = await pagina(token);
    if (r.errors?.length) fallo(operacion, r.errors);
    todos.push(...r.data);
    token = r.nextToken;
  } while (token);
  return todos;
}

const aPrestamo = (p: Schema["Prestamo"]["type"]): PrestamoDB => ({
  id: p.id,
  clienteId: p.clienteId,
  numero: p.numero,
  fecha: p.fecha,
  monto: p.monto,
  interes: p.interes,
  cuota: p.cuota,
});

const aPago = (p: Schema["Pago"]["type"]): PagoDB => ({
  id: p.id,
  prestamoId: p.prestamoId,
  fecha: p.fecha,
  monto: p.monto,
  montoInteres: p.montoInteres,
  montoCapital: p.montoCapital,
  saldoCapitalDespues: p.saldoCapitalDespues,
  interesPendienteDespues: p.interesPendienteDespues,
  nota: p.nota,
  idOperacion: p.idOperacion,
});

const repo: Repositorio = {
  async clienteExiste(id) {
    const { data, errors } = await client.models.Cliente.get({ id }, { selectionSet: ["id"] });
    if (errors?.length) fallo("clienteExiste", errors);
    return !!data;
  },

  async obtenerPrestamo(id) {
    const { data, errors } = await client.models.Prestamo.get({ id });
    if (errors?.length) fallo("obtenerPrestamo", errors);
    return data ? aPrestamo(data) : null;
  },

  async buscarPrestamoPorOperacion(idOperacion) {
    const { data, errors } = await client.models.Prestamo.listPrestamoByIdOperacion({ idOperacion });
    if (errors?.length) fallo("buscarPrestamoPorOperacion", errors);
    return data[0] ? aPrestamo(data[0]) : null;
  },

  async crearPrestamo(d) {
    const { data, errors } = await client.models.Prestamo.create({ ...d, frecuencia: "Mensual" });
    if (errors?.length || !data) fallo("crearPrestamo", errors);
    return aPrestamo(data!);
  },

  async eliminarPrestamo(id) {
    const { errors } = await client.models.Prestamo.delete({ id });
    if (errors?.length) fallo("eliminarPrestamo", errors);
  },

  async siguienteNumeroPrestamo() {
    const ahora = new Date().toISOString();
    const r = await dynamo.send(
      new UpdateItemCommand({
        TableName: process.env.CONTADOR_TABLE,
        Key: { id: { S: "prestamo" } },
        UpdateExpression:
          "ADD valor :uno SET nombre = if_not_exists(nombre, :n), #tipo = if_not_exists(#tipo, :tn), " +
          "createdAt = if_not_exists(createdAt, :ahora), updatedAt = :ahora",
        ExpressionAttributeNames: { "#tipo": "__typename" },
        ExpressionAttributeValues: {
          ":uno": { N: "1" },
          ":n": { S: "prestamo" },
          ":tn": { S: "Contador" },
          ":ahora": { S: ahora },
        },
        ReturnValues: "UPDATED_NEW",
      }),
    );
    return Number(r.Attributes?.valor?.N);
  },

  async listarCuotas(prestamoId) {
    const { data: prestamo, errors } = await client.models.Prestamo.get({ id: prestamoId });
    if (errors?.length || !prestamo) fallo("listarCuotas", errors);
    const filas = await recolectar("listarCuotas", (nextToken) => prestamo!.cuotas({ nextToken }));
    return filas.map<CuotaDB>((c) => ({
      id: c.id,
      numero: c.numero,
      fechaVencimiento: c.fechaVencimiento,
      monto: c.monto,
      pagado: c.pagado,
    }));
  },

  async crearCuotas(prestamoId, cuotas) {
    for (const c of cuotas) {
      const { errors } = await client.models.Cuota.create({ prestamoId, ...c });
      if (errors?.length) fallo("crearCuotas", errors);
    }
  },

  async actualizarCuota(id, pagado) {
    const { errors } = await client.models.Cuota.update({ id, pagado });
    if (errors?.length) fallo("actualizarCuota", errors);
  },

  async eliminarCuota(id) {
    const { errors } = await client.models.Cuota.delete({ id });
    if (errors?.length) fallo("eliminarCuota", errors);
  },

  async listarPagos(prestamoId) {
    const { data: prestamo, errors } = await client.models.Prestamo.get({ id: prestamoId });
    if (errors?.length || !prestamo) fallo("listarPagos", errors);
    const filas = await recolectar("listarPagos", (nextToken) => prestamo!.pagos({ nextToken }));
    return filas.map(aPago);
  },

  async obtenerPago(id) {
    const { data, errors } = await client.models.Pago.get({ id });
    if (errors?.length) fallo("obtenerPago", errors);
    return data ? aPago(data) : null;
  },

  async buscarPagoPorOperacion(idOperacion) {
    const { data, errors } = await client.models.Pago.listPagoByIdOperacion({ idOperacion });
    if (errors?.length) fallo("buscarPagoPorOperacion", errors);
    return data[0] ? aPago(data[0]) : null;
  },

  async crearPago(d) {
    const { data, errors } = await client.models.Pago.create(d);
    if (errors?.length || !data) fallo("crearPago", errors);
    return aPago(data!);
  },

  async actualizarPago(id, reparto) {
    const { errors } = await client.models.Pago.update({ id, ...reparto });
    if (errors?.length) fallo("actualizarPago", errors);
  },

  async eliminarPago(id) {
    const { errors } = await client.models.Pago.delete({ id });
    if (errors?.length) fallo("eliminarPago", errors);
  },
};

interface EventoAppSync {
  info: { fieldName: string };
  arguments: Record<string, unknown>;
  identity?: { claims?: Record<string, unknown> } | null;
}

export const handler = async (event: EventoAppSync): Promise<string> => {
  const a = event.arguments;
  const usuario = String(event.identity?.claims?.email ?? "") || undefined;
  const hoy = hoyRD();

  switch (event.info.fieldName) {
    case "crearPrestamo":
      return JSON.stringify(
        await crearPrestamoServicio(repo, {
          clienteId: String(a.clienteId),
          fecha: String(a.fecha),
          monto: Number(a.monto),
          interes: Number(a.interes),
          idOperacion: String(a.idOperacion),
          creadoPor: usuario,
        }),
      );
    case "eliminarPrestamo":
      return JSON.stringify(await eliminarPrestamoServicio(repo, String(a.prestamoId)));
    case "actualizarCuotas":
      return JSON.stringify(await actualizarCuotas(repo, String(a.prestamoId), hoy));
    case "registrarPago":
      return JSON.stringify(
        await registrarPagoServicio(
          repo,
          {
            prestamoId: String(a.prestamoId),
            fecha: String(a.fecha),
            monto: Number(a.monto),
            nota: a.nota == null ? null : String(a.nota),
            idOperacion: String(a.idOperacion),
            creadoPor: usuario,
          },
          hoy,
        ),
      );
    case "eliminarPago":
      return JSON.stringify(await eliminarPagoServicio(repo, String(a.pagoId)));
    default:
      throw new Error("Operación no soportada.");
  }
};
