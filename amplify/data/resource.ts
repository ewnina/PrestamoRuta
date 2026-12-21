import { a, defineData, type ClientSchema } from "@aws-amplify/backend";
import { negocio } from "../functions/negocio/resource";

/*
 * Dinero: se guarda en CENTAVOS ENTEROS. Se usa a.float() (double) y no a.integer()
 * porque AppSync Int es de 32 bits (máx. ~RD$21.4M en centavos) y el monto máximo
 * permitido es RD$999,999,999. Un double representa enteros exactos hasta 2^53.
 *
 * Autorización: nada público. admin = CRUD; cajero = solo lectura.
 * Cuota y Pago son de solo lectura para todo cliente: solo la Lambda de negocio
 * (fases 3-4) los escribe.
 */
const schema = a.schema({
  Cliente: a
    .model({
      nombre: a.string().required(),
      cedula: a.string(),
      estadoCivil: a.string(),
      telefono1: a.string(),
      telefono2: a.string(),
      direccion: a.string(),
      dondeTrabaja: a.string(),
      proximoA: a.string(),
      vehiculoTipo: a.string(),
      vehiculoMarca: a.string(),
      vehiculoModelo: a.string(),
      vehiculoColor: a.string(),
      vehiculoAnio: a.string(),
      vehiculoChasis: a.string(),
      vehiculoPlaca: a.string(),
      vehiculoMatricula: a.string(),
      referencia1: a.string(),
      telefonoRef1: a.string(),
      referencia2: a.string(),
      telefonoRef2: a.string(),
      // nombre en minúsculas sin tildes + cédula solo dígitos, para búsqueda case-insensitive
      busqueda: a.string().required(),
      prestamos: a.hasMany("Prestamo", "clienteId"),
    })
    .secondaryIndexes((index) => [index("busqueda")])
    .authorization((allow) => [
      allow.groups(["admin"]),
      allow.groups(["cajero"]).to(["read"]),
    ]),

  Prestamo: a
    .model({
      numero: a.integer(),
      clienteId: a.id().required(),
      cliente: a.belongsTo("Cliente", "clienteId"),
      fecha: a.date().required(),
      monto: a.float().required(),
      interes: a.float().required(),
      frecuencia: a.string().required(),
      cuota: a.float().required(),
      idOperacion: a.string(),
      creadoPor: a.string(),
      cuotas: a.hasMany("Cuota", "prestamoId"),
      pagos: a.hasMany("Pago", "prestamoId"),
    })
    .secondaryIndexes((index) => [index("idOperacion")])
    .authorization((allow) => [
      allow.groups(["admin"]),
      allow.groups(["cajero"]).to(["read"]),
    ]),

  Cuota: a
    .model({
      prestamoId: a.id().required(),
      prestamo: a.belongsTo("Prestamo", "prestamoId"),
      numero: a.integer().required(),
      fechaVencimiento: a.date().required(),
      monto: a.float().required(),
      pagado: a.float().required(),
    })
    .authorization((allow) => [allow.groups(["admin", "cajero"]).to(["read"])]),

  Pago: a
    .model({
      prestamoId: a.id().required(),
      prestamo: a.belongsTo("Prestamo", "prestamoId"),
      fecha: a.date().required(),
      monto: a.float().required(),
      montoInteres: a.float().required(),
      montoCapital: a.float().required(),
      saldoCapitalDespues: a.float().required(),
      interesPendienteDespues: a.float().required(),
      nota: a.string(),
      idOperacion: a.string().required(),
      creadoPor: a.string(),
    })
    .secondaryIndexes((index) => [index("idOperacion")])
    .authorization((allow) => [allow.groups(["admin", "cajero"]).to(["read"])]),

  Configuracion: a
    .model({
      empresa: a.string().required(),
      rnc: a.string(),
      direccion: a.string(),
      telefono: a.string(),
      ciudad: a.string(),
      representante: a.string(),
      representanteCedula: a.string(),
      monedaSimbolo: a.string().required(),
      monedaNombre: a.string().required(),
      pagareTitulo: a.string().required(),
      pagareTexto: a.string(),
      pagareTestigos: a.boolean().required(),
      pagareNotario: a.boolean().required(),
      columnas: a.integer().required(),
      cortarPapel: a.boolean().required(),
      lineasFinales: a.integer().required(),
    })
    .authorization((allow) => [
      allow.groups(["admin"]),
      allow.groups(["cajero"]).to(["read"]),
    ]),

  Contador: a
    .model({
      nombre: a.string().required(),
      valor: a.integer().required(),
    })
    .authorization((allow) => [allow.groups(["admin"]).to(["read"])]),

  // Toda mutación de saldos pasa por la Lambda de negocio (montos en centavos).
  crearPrestamo: a
    .mutation()
    .arguments({
      clienteId: a.id().required(),
      fecha: a.date().required(),
      monto: a.float().required(),
      interes: a.float().required(),
      idOperacion: a.string().required(),
    })
    .returns(a.json())
    .handler(a.handler.function(negocio))
    .authorization((allow) => [allow.groups(["admin"])]),

  eliminarPrestamo: a
    .mutation()
    .arguments({ prestamoId: a.id().required() })
    .returns(a.json())
    .handler(a.handler.function(negocio))
    .authorization((allow) => [allow.groups(["admin"])]),

  actualizarCuotas: a
    .mutation()
    .arguments({ prestamoId: a.id().required() })
    .returns(a.json())
    .handler(a.handler.function(negocio))
    .authorization((allow) => [allow.groups(["admin", "cajero"])]),

  registrarPago: a
    .mutation()
    .arguments({
      prestamoId: a.id().required(),
      fecha: a.date().required(),
      monto: a.float().required(),
      nota: a.string(),
      idOperacion: a.string().required(),
    })
    .returns(a.json())
    .handler(a.handler.function(negocio))
    .authorization((allow) => [allow.groups(["admin", "cajero"])]),

  eliminarPago: a
    .mutation()
    .arguments({ pagoId: a.id().required() })
    .returns(a.json())
    .handler(a.handler.function(negocio))
    .authorization((allow) => [allow.groups(["admin"])]),
}).authorization((allow) => [allow.resource(negocio)]);

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: "userPool",
  },
});
