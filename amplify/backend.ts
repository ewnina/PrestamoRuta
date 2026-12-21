import { defineBackend } from "@aws-amplify/backend";
import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { negocio } from "./functions/negocio/resource";

const backend = defineBackend({
  auth,
  data,
  negocio,
});

// El contador de números de préstamo usa un ADD atómico de DynamoDB (AppSync no lo ofrece).
const tablaContador = backend.data.resources.tables["Contador"];
tablaContador.grantReadWriteData(backend.negocio.resources.lambda);
backend.negocio.addEnvironment("CONTADOR_TABLE", tablaContador.tableName);

// Respaldo: Point-in-Time Recovery en todas las tablas de DynamoDB.
for (const tabla of Object.values(backend.data.resources.cfnResources.amplifyDynamoDbTables)) {
  tabla.pointInTimeRecoveryEnabled = true;
}
