import { generateClient } from "aws-amplify/data";
import "@/lib/amplify-client";
import type { Schema } from "../../../amplify/data/resource";
import { ErrorRemoto, type Modelo, type OperacionOutbox, type RegistroRemoto, type Remoto } from "./tipos";

let cliente: ReturnType<typeof generateClient<Schema>> | null = null;
const c = () => (cliente ??= generateClient<Schema>());

type ErroresGql = readonly { message: string; errorType?: string }[] | undefined;
type Pagina<T> = { data: T[]; nextToken?: string | null; errors?: ErroresGql };

const NEGOCIO = /^[A-ZÁÉÍÓÚÑ]/;
const TECNICO = /lambda|appsync|dynamodb|graphql|unauthorized|token|network|timeout|cannot|failed|exception/i;

function esFalloDeRed(e: unknown): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const msg = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /network|failed to fetch|load failed|timeout|offline/i.test(msg);
}

function clasificar(errors: NonNullable<ErroresGql>): ErrorRemoto {
  const e = errors[0];
  if (/unauthorized|not authorized|token|UnauthorizedException/i.test(`${e.errorType ?? ""} ${e.message}`)) {
    return new ErrorRemoto("auth", "Sesión no autorizada.");
  }
  // Los mensajes de negocio de la Lambda están en español y empiezan con mayúscula (p. ej. «El monto excede…»).
  if (NEGOCIO.test(e.message) && !TECNICO.test(e.message)) return new ErrorRemoto("negocio", e.message);
  return new ErrorRemoto("red", "Error del servidor.");
}

async function protegido<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ErrorRemoto) throw e;
    if (esFalloDeRed(e)) throw new ErrorRemoto("red", "Sin conexión con el servidor.");
    if (e instanceof Error && /NotAuthorized|No current user|not authenticated/i.test(`${e.name} ${e.message}`)) {
      throw new ErrorRemoto("auth", "Sesión no autorizada.");
    }
    throw e;
  }
}

async function recorrer<T>(pagina: (token?: string | null) => Promise<Pagina<T>>): Promise<T[]> {
  const todos: T[] = [];
  let token: string | null | undefined;
  do {
    const r = await pagina(token);
    if (r.errors?.length) throw clasificar(r.errors);
    todos.push(...r.data);
    token = r.nextToken;
  } while (token);
  return todos;
}

const limpiar = (r: object): RegistroRemoto => {
  const plano = Object.fromEntries(Object.entries(r).filter(([, v]) => typeof v !== "function"));
  return plano as RegistroRemoto;
};

const filtro = (desde: string | null) => (desde ? { updatedAt: { ge: desde } } : undefined);

export const remotoAmplify: Remoto = {
  leerCambios(modelo: Modelo, desde: string | null): Promise<RegistroRemoto[]> {
    return protegido(async () => {
      const f = filtro(desde);
      switch (modelo) {
        case "Cliente":
          return (await recorrer((nextToken) => c().models.Cliente.list({ filter: f, nextToken }))).map(limpiar);
        case "Prestamo":
          return (await recorrer((nextToken) => c().models.Prestamo.list({ filter: f, nextToken }))).map(limpiar);
        case "Cuota":
          return (await recorrer((nextToken) => c().models.Cuota.list({ filter: f, nextToken }))).map(limpiar);
        case "Pago":
          return (await recorrer((nextToken) => c().models.Pago.list({ filter: f, nextToken }))).map(limpiar);
        case "Configuracion":
          return (await recorrer((nextToken) => c().models.Configuracion.list({ filter: f, nextToken }))).map(limpiar);
      }
    });
  },

  leerIds(modelo: Modelo): Promise<string[]> {
    return protegido(async () => {
      const ids = async <T extends { id: string }>(p: (t?: string | null) => Promise<Pagina<T>>) =>
        (await recorrer(p)).map((x) => x.id);
      switch (modelo) {
        case "Cliente": return ids((nextToken) => c().models.Cliente.list({ selectionSet: ["id"], nextToken }));
        case "Prestamo": return ids((nextToken) => c().models.Prestamo.list({ selectionSet: ["id"], nextToken }));
        case "Cuota": return ids((nextToken) => c().models.Cuota.list({ selectionSet: ["id"], nextToken }));
        case "Pago": return ids((nextToken) => c().models.Pago.list({ selectionSet: ["id"], nextToken }));
        case "Configuracion": return ids((nextToken) => c().models.Configuracion.list({ selectionSet: ["id"], nextToken }));
      }
    });
  },

  ejecutar(op: OperacionOutbox): Promise<void> {
    return protegido(async () => {
      const r =
        op.tipo === "registrarPago"
          ? await c().mutations.registrarPago({
              prestamoId: op.payload.prestamoId,
              fecha: op.payload.fecha,
              monto: op.payload.monto,
              nota: op.payload.nota,
              idOperacion: op.idOperacion,
            })
          : await c().mutations.actualizarCuotas({ prestamoId: op.payload.prestamoId });
      if (r.errors?.length) throw clasificar(r.errors);
    });
  },
};
