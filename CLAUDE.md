# Prompt: LMS (Loan Management System) en Next.js sobre AWS Amplify

## Rol y objetivo

Actúa como arquitecto y desarrollador full-stack senior. Construye desde cero **LMS (Loan Management System)**, una aplicación web para gestionar préstamos personales sin fecha de vencimiento, usando **Next.js (App Router, TypeScript) desplegado en AWS Amplify Hosting (Gen 2)**. Es la migración de una app existente en ASP.NET Core MVC + SQLite; las reglas de negocio de este documento son la fuente de verdad y **no deben cambiarse**.

La interfaz y todos los textos están en **español**. Moneda por defecto: `RD$` (pesos dominicanos). Cultura fija `en-US` para números (`1,000.50`), fechas mostradas `dd/MM/yyyy`.

## Stack y arquitectura AWS

- **Next.js 15+** (App Router, Server Components + Server Actions), **TypeScript estricto**, **Tailwind CSS v4**.
- **AWS Amplify Gen 2** (código en `amplify/`): `defineAuth`, `defineData`, `defineFunction`, `defineStorage` si se necesita.
- **Auth**: Amazon Cognito (email + contraseña). Todas las rutas requieren sesión; un solo grupo `admin` (opcional `cajero` con solo Pagos/Cobranza). Middleware de Next.js protege rutas con `@aws-amplify/adapter-nextjs` (`runWithAmplifyServerContext`).
- **Datos**: Amplify Data (AppSync + DynamoDB). Autorización `allow.groups(['admin'])`. Los datos son reales de clientes: nada público (`allow.guest` prohibido).
- **Lógica de negocio crítica en el servidor**, nunca en el cliente: Lambda(s) con `defineFunction` expuestas como mutations/queries personalizadas (`a.mutation().handler(a.handler.function(...))`) para: generar cuotas, registrar pago, eliminar pago (reproducir pagos), resumen de préstamo. Esto da atomicidad y evita que el cliente manipule saldos.
- **PWA offline-first** instalable (ver sección "PWA y modo sin conexión") con **Serwist** (`@serwist/next`) para el service worker, manifest y caché; **Dexie** (IndexedDB) para datos locales y cola de operaciones.
- **PDF del pagaré**: generado en servidor (Route Handler o Lambda) con `pdf-lib` o `@react-pdf/renderer`, fuente Times (embebida, no depender de fuentes del SO), tamaño **oficio** (8.5x13 in).
- **Recibos**: ver sección "Impresión de recibos (térmica Bluetooth)"; se generan y envían **en el dispositivo** (Web Bluetooth), no desde el servidor.
- Infra por código; ramas `main` (prod) y `dev` (sandbox/preview) con `amplify.yml` en la raíz. Variables de entorno/secretos con `secret()` de Amplify.
- Región configurable; documentar el costo estimado esperado (DynamoDB on-demand).

## Modelo de datos (Amplify Data)

Usa `a.schema` con estos modelos (IDs `id` autogenerados; fechas como `a.date()`; dinero como `a.float()` **redondeando siempre a 2 decimales** en la lógica, o centavos enteros si prefieres; documenta la decisión):

**Cliente**: `nombre` (req, ≤150), `cedula` (regex `^\d{3}-?\d{7}-?\d$`, formato 000-0000000-0), `estadoCivil`, `telefono1`, `telefono2`, `direccion`, `dondeTrabaja`, `proximoA`, `vehiculoTipo`, `vehiculoMarca`, `vehiculoModelo`, `vehiculoColor`, `vehiculoAnio`, `vehiculoChasis`, `vehiculoPlaca` (placa y registro), `vehiculoMatricula`, `referencia1`, `telefonoRef1`, `referencia2`, `telefonoRef2`. Relación `hasMany` Prestamos. Índice secundario por `nombre` para búsqueda.

**Prestamo**: `clienteId` (req), `fecha` (req), `monto` (>0, ≤999,999,999), `interes` (0–100, % mensual), `frecuencia` (siempre `"Mensual"`), `cuota` (= `round2(monto × interes / 100)`, MidpointRounding.AwayFromZero). `belongsTo` Cliente, `hasMany` Cuotas y Pagos. Número de préstamo secuencial legible (contador atómico en una tabla `Contador`).

**Cuota**: `prestamoId`, `numero`, `fechaVencimiento`, `monto`, `pagado`. `pendiente = monto - pagado` (derivado, no guardado).

**Pago**: `prestamoId`, `fecha`, `monto` (>0), `montoInteres`, `montoCapital`, `saldoCapitalDespues`, `interesPendienteDespues`, `nota` (≤200).

**Configuracion** (un solo registro): `empresa` (req), `rnc`, `direccion`, `telefono`, `ciudad` (lugar de firma y jurisdicción), `representante`, `representanteCedula`, `monedaSimbolo` (def. `RD$`), `monedaNombre` (def. `PESOS DOMINICANOS`), `pagareTitulo` (def. `PAGARÉ`), `pagareTexto` (≤20,000, null = plantilla por defecto), `pagareTestigos` (bool), `pagareNotario` (bool), `columnas` recibo (20–80, def. 40), `cortarPapel`, `lineasFinales` (0–30, def. 4).

## Reglas de negocio (NO cambiar)

- Interés mensual = `Monto × Interes%` sobre el capital **original**. Frecuencia siempre mensual.
- El préstamo **no vence**: vive hasta que saldo de capital = 0 y no hay interés pendiente.
- Se genera un mes de interés en cada aniversario de `Prestamo.fecha` (`fecha + n meses`, con el comportamiento de `AddMonths`: si el día no existe, usa el último día del mes).
- **Etapa 1**: mientras capital abonado < 50% del monto original, la cuota es `Cuota`. **Etapa 2** (≥ 50%): `Cuota / 2` fija hasta saldar.
- Las cuotas se **generan manualmente** (botón "Actualizar cuotas" en Pagos y en estado de cuenta; **idempotente**) y se guardan en `Cuota`. Registrar un pago actualiza antes las cuotas de ese préstamo.
- Un pago es **un solo monto** con reparto automático: primero interés pendiente (cuota más antigua primero), el resto a capital. Se rechaza si excede lo que se debe (interés pendiente + saldo de capital).
- **Atrasado** = al menos una cuota con pendiente > 0. Saldo, interés pendiente, meses de atraso, etapa y estado **se derivan** de Cuotas y Pagos, no se guardan.
- **Eliminar un pago** reproduce todos los pagos del préstamo desde cero (`aplicarPagos`) y recalcula `pagado` de cuotas y los campos `*Despues` de cada pago.
- Cada `Pago` guarda `saldoCapitalDespues` e `interesPendienteDespues` para que el recibo refleje el momento del pago.
- Un préstamo con cuotas o pagos **solo permite cambiar el cliente**; no se elimina si tiene pagos. Un cliente con préstamos no se elimina.
- Toda pantalla que muestre saldos usa **una única función `resumir(prestamo, cuotas, pagos)`** (módulo puro y testeable en `lib/negocio/`); nunca recalcular en otro lado.
- Las funciones puras de negocio deben tener **tests unitarios (Vitest)** que cubran: etapa 1→2, redondeo, fin de mes (31 ene → 28/29 feb), reparto de pago, rechazo por exceso, eliminación y reproducción de pagos, idempotencia de generar cuotas.

## Módulos y pantallas

Layout estilo **AdminLTE** con Tailwind: sidebar colapsable, navbar, encabezado de contenido con título y breadcrumb, footer. Componentes reutilizables: `Card`, `Button`, `Table`, `Badge`, `SmallBox` (KPI), `Paginacion`, `Modal`, `Toast`. `form-control` de 30px de alto. Responsive. Sin jQuery/Bootstrap.

1. **Dashboard**: KPIs (capital prestado, capital por cobrar, interés pendiente, préstamos activos, atrasados, cobrado del mes), gráfico de cobros por mes y lista de préstamos atrasados.
2. **Clientes**: listado con búsqueda por nombre/cédula (case-insensitive) y paginación; formulario en **dos pestañas**: "Datos del cliente" y "Vehículo en garantía" (más referencias). No se elimina si tiene préstamos.
3. **Préstamos**: listado (cliente, monto, saldo, estado, etapa) con filtros y paginación; formulario con **autocompletado de cliente con lupa** (búsqueda remota con debounce); cuota calculada en vivo; detalle con estado de cuenta, cuotas y pagos; botón "Actualizar cuotas"; botón "Imprimir pagaré".
4. **Pagos**: buscar préstamo, ver resumen (`resumir`), registrar pago (fecha, monto, nota) con vista del reparto interés/capital antes de confirmar, eliminar pago, **reimprimir recibo**.
5. **Cobranza**: préstamos atrasados con meses de atraso e interés pendiente, búsqueda y paginación; acceso directo a registrar pago.
6. **Reportes**: préstamos, pagos por rango de fechas, cartera atrasada, estado de cuenta por cliente. Paginación (10/25/50/100/todos); "Imprimir" muestra **todas las filas** (`tamano=0`) y abre `window.print()` con CSS de impresión; **los totales son siempre del reporte completo**. Exportar a CSV.
7. **Configuración**: pestañas Empresa, Moneda, Recibo, **Pagaré**. En Pagaré: editor del texto con **vista previa en PDF** (usa lo que hay en pantalla sin guardar) y "Restaurar plantilla".

Paginación: parámetros URL `pagina` y `tamano` (10/25/50/100, 0 = todos), conservando `q` y demás filtros. Los listados que dependen de `resumir` paginan en memoria del servidor; Clientes pagina en la consulta.

## Pagaré (PDF)

- Texto configurable en `Configuracion.pagareTexto` (null → `PLANTILLA_POR_DEFECTO`). Párrafos separados por línea en blanco, `**negrita**` y variables `{{NOMBRE}}`.
- Lista oficial de variables en una constante `VARIABLES_PAGARE` (cliente, cédula, estado civil, dirección, monto en números y **en letras** —porté `NumeroALetras` al español dominicano—, interés, cuota, fecha, ciudad, empresa, RNC, representante, datos del vehículo, etc.). Validar al guardar que **no existan variables desconocidas**.
- Título configurable; opciones para incluir firmas de testigos y notario; **tamaño oficio**; datos del vehículo y estado civil del deudor incluidos.
- Vista previa en Configuración sin guardar (POST con el texto actual → PDF inline).

## PWA y modo sin conexión

Objetivo: el cobrador puede **consultar clientes/préstamos, registrar pagos e imprimir recibos sin internet**, y todo se sincroniza al volver la conexión.

**PWA**
- `manifest.webmanifest` (nombre "LMS", `display: standalone`, `lang: es`, íconos 192/512 y maskable, `theme_color`), instalable en Android/iOS/escritorio. Botón "Instalar app" y aviso de actualización disponible (SW `skipWaiting` con confirmación del usuario).
- Service worker con Serwist: precache del app shell y assets; `NetworkFirst` para navegación con fallback a página `/offline`; `StaleWhileRevalidate` para estáticos. **Nunca cachear respuestas autenticadas de la API en el SW** (los datos van a IndexedDB, no a la Cache API).
- Indicador global de estado: En línea / Sin conexión / Sincronizando (N pendientes) / Error de sync.

**Datos locales (Dexie/IndexedDB)**
- Réplica local de `Cliente`, `Prestamo`, `Cuota`, `Pago` y `Configuracion`, cargada tras el login y refrescada por sincronización incremental (`updatedAt`). Si el dispositivo es compartido, **cifrar** los datos locales (WebCrypto, clave derivada de la sesión) y **borrarlos al cerrar sesión**. Los datos son de clientes reales (cédulas).
- La app lee siempre de IndexedDB (stale-while-revalidate) y muestra saldos con el **mismo módulo puro `lib/negocio/resumir.ts`** ejecutado en el cliente, de modo que el cálculo offline es idéntico al del servidor.

**Cola de operaciones (outbox)**
- Operaciones permitidas offline: registrar pago, crear/editar cliente, crear préstamo, actualizar cuotas. Eliminar pago y cambios de Configuración requieren conexión.
- Cada operación se guarda en una tabla `outbox` con `idOperacion` (UUID generado en el cliente, **clave de idempotencia**), tipo, payload, fecha local, estado (`pendiente|enviando|error|conflicto`) y reintentos con backoff.
- Al registrar un pago offline: aplicar el reparto localmente (optimista), generar el recibo con los saldos calculados localmente y marcarlo **"Pendiente de sincronizar"**.
- Sincronización: Background Sync API cuando exista, y además evento `online`/`visibilitychange`/botón manual (iOS no soporta Background Sync). Se envía en orden FIFO por préstamo a la Lambda de negocio, que **es la autoridad**: valida de nuevo, recalcula y guarda `saldoCapitalDespues`/`interesPendienteDespues` definitivos; la Lambda debe ser **idempotente por `idOperacion`**.
- Conflictos (ej. el pago excede lo adeudado porque otro dispositivo ya pagó, préstamo editado, cliente eliminado): no descartar en silencio; pasar a `conflicto`, mostrar pantalla "Pendientes y conflictos" con opciones Reintentar / Editar monto / Descartar, y reconciliar la copia local con el servidor.
- Si el recibo impreso offline difiere de los saldos definitivos tras sincronizar, avisar y permitir reimprimir el recibo corregido.
- Los IDs de registros creados offline son UUID del cliente (no autoincrementales); el **número de préstamo secuencial** se asigna en el servidor al sincronizar y mientras tanto se muestra "Pendiente".

**Límites a documentar**: Safari/iOS purga IndexedDB tras ~7 días sin uso si no está instalada la PWA; pedir `navigator.storage.persist()`. El pagaré en PDF y los reportes pesados requieren conexión, salvo que se precacheen las plantillas y se genere el PDF en el cliente (opcional, fase final).

## Impresión de recibos (térmica Bluetooth)

El original imprimía RAW (ESC/POS, PC850) a una EPSON TM-U220 vía winspool, lo cual **no es posible desde la nube ni desde una PWA**. El nuevo flujo es **directo desde el navegador a una impresora térmica Bluetooth**, y debe funcionar **sin conexión**.

1. **Web Bluetooth (BLE/GATT)** en `lib/impresion/bluetooth.ts`: `navigator.bluetooth.requestDevice` con `optionalServices` de las impresoras BLE comunes (`0000ffe0-…`, `000018f0-…`, `49535343-fe7d-4ae5-8fa9-9fafd205e455`, `e7810a71-73ae-499d-8c15-faa9aef0c3f2`) y autodescubrimiento de la característica con propiedad `write`/`writeWithoutResponse`. Guardar el dispositivo elegido (`navigator.bluetooth.getDevices()` donde exista) y **reconectar automáticamente**; manejar `gattserverdisconnected` con reintento.
2. **Envío por fragmentos** (chunks de 20–180 bytes según MTU, configurable) con pequeña pausa entre escrituras y cola de impresión para no perder datos.
3. **Constructor ESC/POS** en `lib/impresion/escpos.ts` (TypeScript puro, usable offline y en tests): inicializar, página de códigos **CP858/PC850** para tildes y ñ (configurable porque varía por modelo), negrita, alineación, doble ancho, separadores, ancho en columnas configurable (**32 para 58 mm, 42/48 para 80 mm**), líneas finales y corte (`GS V`) opcional. Mismo contenido que el recibo original: empresa/RNC/dirección/teléfono, número de recibo, fecha, cliente, préstamo, monto, aplicado a interés y capital, **saldo de capital e interés pendiente después del pago**, leyenda "PENDIENTE DE SINCRONIZAR" si aplica.
4. **Interfaz `ImpresoraAdapter`** (`conectar`, `imprimir(bytes)`, `estado`) con implementaciones: `BluetoothBleAdapter` (principal), `VistaPreviaHtmlAdapter` (fallback `window.print()` con `@media print` a 58/80 mm) y `RawBtAdapter` opcional (intent/URL scheme de la app RawBT en Android para impresoras Bluetooth clásicas SPP).
5. **UI en Configuración → Recibo**: "Emparejar impresora", estado de conexión, ancho de papel, página de códigos, tamaño de chunk, cortar papel, líneas finales y botón **"Probar impresora"** (recibo de ejemplo con tildes y ñ). En Pagos: botones "Imprimir recibo" y "Reimprimir".
6. **Compatibilidad y limitaciones a documentar claramente**:
   - Web Bluetooth solo funciona en **Chrome/Edge (Android y escritorio) sobre HTTPS** y requiere gesto del usuario para emparejar; **no existe en Safari/iOS** (usar RawBT/fallback de impresión del sistema o un navegador compatible).
   - Solo soporta impresoras **BLE**; las de Bluetooth clásico (SPP) no son accesibles desde Web Bluetooth (usar RawBT).
   - La **EPSON TM-U220 original (matriz de puntos, serial/paralelo) no tiene Bluetooth**: recomendar una térmica BLE de 58/80 mm compatible ESC/POS, o un adaptador. Los comandos de la TM-U220 difieren en parte (impacto, 2 colores, 40 columnas): mantener un perfil `perfilImpresora` (`termica58`, `termica80`, `epsonU220`).
   - Probar con al menos una impresora real y documentar modelos validados.

## Datos de prueba

Pantalla en Configuración → "Datos de prueba", **solo en el entorno sandbox/dev** (nunca en prod): genera 11 clientes, 11 préstamos y 24 pagos usando la lógica real (`generarCuotas` y `registrarPago` aceptan fecha opcional para simular historial). Los clientes llevan `dondeTrabaja = "DATOS DE PRUEBA"` y "Borrar" elimina solo esos.

## Seguridad y calidad

- Validación con **Zod** compartida cliente/servidor; mensajes en español.
- Toda mutación de saldos pasa por la Lambda de negocio (también la cola offline al sincronizar, con idempotencia por `idOperacion`); el cliente nunca escribe `Cuota`/`Pago` directamente (`allow` de solo lectura para el cliente en esos modelos).
- Agregar `idOperacion` a `Pago` (índice único lógico) y `updatedAt` a todos los modelos para la sincronización incremental.
- Auditoría mínima: `creadoPor` y `creadoEn` en Pago y Préstamo.
- No loguear cédulas ni teléfonos. Respaldo: habilitar **DynamoDB Point-in-Time Recovery** y documentar la restauración.
- Accesibilidad básica (labels, foco, contraste) y manejo de errores con toasts.
- ESLint + Prettier; tests Vitest para `lib/negocio/*` y `lib/impresion/escpos.ts` (snapshot de bytes); un smoke test e2e (Playwright) del flujo: crear cliente → préstamo → actualizar cuotas → pago → recibo.
- Tests e2e de modo offline (Playwright `context.setOffline(true)`): registrar pago sin conexión, recibo "pendiente", reconectar y verificar sincronización, idempotencia (reenviar la misma operación no duplica) y conflicto por exceso de monto.
- Lighthouse PWA/instalable en verde; probar en un Android real con impresora BLE.

## Estructura sugerida

```
amplify/
  auth/resource.ts
  data/resource.ts
  functions/negocio/{handler.ts,resource.ts}
  backend.ts
src/
  app/(auth)/login/
  app/(app)/{dashboard,clientes,prestamos,pagos,cobranza,reportes,configuracion}/
  app/api/{pagare,recibo}/route.ts
  components/{layout,ui}/
  app/{manifest.ts,sw.ts,offline/page.tsx}
  lib/negocio/{resumir.ts,generarCuotas.ts,aplicarPagos.ts,numeroALetras.ts,pagare.ts}
  lib/offline/{db.ts,outbox.ts,sync.ts,cifrado.ts}
  lib/impresion/{escpos.ts,bluetooth.ts,adapters.ts,recibo.ts}
  lib/{amplify-server.ts,validaciones.ts,formato.ts}
amplify.yml
```

## Entregables y forma de trabajar

1. Plan corto (fases) y confirmación de decisiones abiertas antes de codificar: manejo de dinero (float vs centavos), grupos de Cognito, librería de PDF, modelo exacto de impresora Bluetooth (BLE vs clásica) y si los dispositivos son personales o compartidos (cifrado local).
2. Implementa por fases: (1) scaffolding Amplify + Auth + layout; (2) modelos y Clientes; (3) `lib/negocio` con tests; (4) Préstamos, Pagos, Cobranza; (5) Pagaré PDF; (6) Recibos ESC/POS + impresión Bluetooth; (7) PWA, IndexedDB, outbox y sincronización; (8) Dashboard y Reportes; (9) Configuración y datos de prueba; (10) despliegue.
3. README con: cómo correr el sandbox (`npx ampx sandbox`), conectar el repo a Amplify Hosting, variables de entorno, migración de datos desde `prestamo.db` (script que lee SQLite y carga a DynamoDB vía el backend, **sin versionar jamás datos reales**) y checklist de despliegue.
4. Al terminar cada fase, verifica con `npm run build`, `npm run lint` y tests; reporta qué probaste y qué no.

Criterio de aceptación: con los mismos datos de entrada, `resumir` produce exactamente los mismos saldos, interés pendiente, etapa y estado que la app ASP.NET original.
