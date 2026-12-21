import { defineFunction } from "@aws-amplify/backend";

export const negocio = defineFunction({
  name: "negocio",
  entry: "./handler.ts",
  timeoutSeconds: 60,
  memoryMB: 512,
  // Mismo stack que Data: evita la dependencia circular con allow.resource() y permite
  // dar acceso a la tabla Contador.
  resourceGroupName: "data",
});
