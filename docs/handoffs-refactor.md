# Recepción y retiros: bandeja operativa y escaneo contextual

Fecha: 14 de diciembre de 2026.

## Diagnóstico y plan aplicado

`HandoffsPage.tsx` reunía consultas, clasificación, campo QR, cámara, selección y tres tarjetas permanentes. El campo ocupaba casi toda la fila, sede/actualización estaban fuera del listado y se renderizaban categorías vacías simultáneamente. La cámara se mostraba como video dentro de la página.

La identificación existente es local: `interpretScan` reconoce seis dígitos o `LDH1:<solicitud>:<tipo>:<token>`. No existe en esta entrada una consulta que resuelva la solicitud a partir de seis dígitos. El QR aporta solicitud y tipo; el código manual requiere elegir la solicitud y confirmar esa elección. Las validaciones definitivas permanecen en el detalle.

El plan aplicado fue: extraer el modelo sin cambiar formatos ni etapas; conservar los servicios y la suscripción; crear bandeja/pestañas/tabla; compactar la entrada rápida; trasladar exclusivamente la cámara a un diálogo; comprobar navegación, foco, recursos multimedia y regresiones de custodia. Los riesgos principales eran cerrar durante una solicitud de cámara, duplicar lecturas y perder el contexto visual al volver del detalle.

## Cambios implementados

- Cabecera institucional breve y dos superficies: validación rápida y movimientos pendientes.
- Un campo de texto sin límite artificial de seis caracteres, compatible con escritura, pegado y lector que envía Enter. No convierte el código a número; conserva ceros iniciales.
- Continuar identifica el formato y navega, o deja el código manual pendiente de elegir solicitud. No verifica ni confirma custodia.
- Cámara únicamente al abrir el diálogo «Escanear código QR», con visor, guía, estado, errores, reintento y alternativa manual. No se añadió selector ficticio de dispositivos.
- Una bandeja con pestañas para Llegan a planta, Salen a reparto y Retiro en sede; navegación por flechas/Home/End y panel asociado accesible.
- Tabla de solicitud, cliente, sede y acción contextual. No añade columnas de chofer/prendas, porque el resumen actual no devuelve esos datos.
- Búsqueda sobre identificador/nombre, sede y Actualizar integrados en la bandeja. Cambiar controles visuales no vuelve a consultar el servidor.
- Los contadores se calculan por sede sobre los registros cargados y no cambian al buscar. El pie diferencia resultados y registros de la categoría.
- Se conserva el límite preexistente de 100 por etapa. Si el total del servidor es mayor que los datos recibidos, se advierte que búsqueda, filtros y contadores corresponden al conjunto cargado. No se presenta esa búsqueda parcial como global.
- Las actualizaciones conservan filas y contexto. Un error identifica los datos como pertenecientes a la última consulta, permite reintento y no presenta las cifras como definitivas.
- Los códigos manuales conservan el reconocimiento previo de la solicitud para evitar consumir intentos en otra. Se presenta en el mismo panel, con la misma advertencia y confirmación explícita, en vez de abrir un segundo modal. No es un formulario de validación ni ejecuta transiciones.
- Pestaña, sede y búsqueda se guardan como contexto no sensible en el estado de la entrada de historial, sin nuevos parámetros URL. Los códigos, QR, cámara y selección temporal no se persisten ahí.
- Filas etiquetadas y controles adaptables al ancho real del contenido. Se mantienen logos y navegación global.

## Archivos y componentes

| Archivo | Responsabilidad |
|---|---|
| `src/features/handoffs/HandoffsPage.tsx` | Orquestación, entrada rápida, navegación original y reconocimiento explícito de solicitud para códigos manuales. Reexporta `QUEUES` e `interpretScan`. |
| `src/features/handoffs/model.ts` | Las tres categorías existentes, parser original de códigos y búsqueda/presentación pura. |
| `src/features/handoffs/usePendingMovements.ts` | Tres consultas por estado, sedes, actualización y descarte de respuestas superadas o posteriores al desmontaje. |
| `src/features/handoffs/PendingMovements.tsx` | Pestañas, contadores, barra integrada, tabla compartida y estados de carga/vacío/error. |
| `src/features/handoffs/CameraScannerModal.tsx` | Único modal nuevo del módulo: cámara, feedback, cancelación y retorno al campo manual. |
| `src/features/handoffs/handoffs.css` | Distribución por ancho disponible, superficies, tabla adaptable y visor. |
| `src/features/custody/useQrScanner.ts` | Lector ZXing compartido; control del stream, cierre, estado e inhibición de detecciones repetidas. Conserva `active`, `toggle` y `videoRef` para el detalle. |
| `tests/handoffs-entry.spec.cjs` | Pruebas previas adaptadas de tres tarjetas a pestañas y del reconocimiento manual a la presentación integrada. |
| `tests/handoffs-redesign.spec.cjs` | Bandeja, contexto, concurrencia, navegación, cámara simulada y responsive. |
| `tests/handoffs-presentation.test.cjs` | Estados/tipos exactos, formatos QR, ceros iniciales y búsqueda por sede. |

Se reutilizan `PageHeader`, `Modal`, `FilterSelect`, estilos compartidos de controles, servicios HTTP y `useOrderStatusRealtime`. Se mantiene ZXing y no se añaden dependencias, sockets ni polling. Los patrones visuales toman como referencia Despacho, sin compartir ni mezclar sus reglas de asignación.

No se eliminaron componentes compartidos. Los formularios `FacilityReceptionPanel`, `DispatchCustodyPanel` y `CustodyCodeField` conservan sus responsabilidades e interfaces.

## Protección del flujo operativo

| Categoría | Estado consultado | Traspaso enviado al detalle | Acción |
|---|---|---|---|
| Llegan a planta | `HEADING_TO_FACILITY` | `DRIVER_TO_FACILITY` | Validar recepción |
| Salen a reparto | `DELIVERY_ASSIGNED` | `FACILITY_TO_DRIVER` | Validar salida |
| Retiro en sede | `READY_FOR_PICKUP` | `FACILITY_TO_CUSTOMER` | Validar retiro |

Se siguen usando `listOrders({status, pageSize:100})` y `getFacilities()`. El backend conserva su `scopeFilter(user)` en el listado. Búsqueda y filtro local solo reducen los registros recibidos; no habilitan acceso a otra sede. El filtro de sede no restringe artificialmente la identificación por QR, que conserva su camino autorizado por el detalle.

La navegación mantiene `/operations/orders/:id`, `custodia` y `traspaso`. El detalle sigue leyendo y retirando estos parámetros de la URL. No se crearon rutas ni un endpoint nuevo de resolución. El significado de los tipos QR y la validación del token no cambian.

La entrada no importa ni llama `verifyHandoff`, `completeOrder` ni otros servicios de mutación. Un escaneo solo identifica el contexto; no recibe prendas, inicia recorridos, entrega al chofer, valida autorizados ni finaliza pedidos. Los controles de identidad, cantidad, diferencias, vigencia, intentos, conflictos, auditoría y permisos siguen en el detalle/backend.

Se conserva el aviso y la aceptación expresa antes de enviar un código manual a una solicitud. Si la solicitud deja de estar en esa categoría, se deshabilita el acceso con ese código y se muestra el motivo conocido, sin inventar quién procesó el movimiento.

## Cámara, recursos y concurrencia

Se conserva `BrowserQRCodeReader`, usando `decodeFromStream` con las mismas restricciones de cámara trasera que `decodeFromVideoDevice(undefined)`. El cambio permite conservar referencia al stream antes de terminar la inicialización del lector.

Cerrar, usar la alternativa manual, navegar o detectar un resultado detiene las pistas y los controles. Si el permiso llega después de cerrar, el stream recién obtenido se detiene sin crear un lector. Si los controles terminan de iniciar tarde, se detienen y se ignoran resultados antiguos. Cada sesión entrega como máximo un resultado, aunque varios frames contengan el mismo QR.

No se almacenan fotos, frames, grabaciones ni códigos en logs. El formulario no intercepta teclas globales: el lector externo usa el campo de código enfocado.

La sincronización de bandeja utiliza la suscripción existente. Una generación identifica cada consulta y descarta respuestas superadas. Los clics repetidos de Actualizar no duplican la consulta manual. Las respuestas posteriores al desmontaje no actualizan la vista.

La actualización de pestaña/sede/búsqueda es atómica en estado local y se refleja después en el historial. Esto evita que dos cambios rápidos se sobrescriban entre sí; regresar desde el detalle restaura el contexto y consulta datos actuales.

## Accesibilidad y adaptación

- Pestañas con `tablist`, `tab`, `tabpanel`, selección, foco y navegación por flechas/Home/End.
- Inputs etiquetados, errores asociados, mensajes de estado y acciones con nombres contextuales.
- Diálogo nativo compartido con foco contenido, Escape, restauración al origen y fondo bloqueado.
- La alternativa manual cierra la cámara y enfoca el campo de código.
- El reconocimiento de solicitud manual recibe foco sin atrapar el teclado y permite cancelar.
- La tabla adapta sus filas al contenido, sin scroll horizontal global. Los controles se apilan cuando el contenedor lo requiere, incluso con sidebar expandido o mini.
- Resoluciones de prueba: 1920×1080, 1440×900, 1366×768, 1024×768, 768×1024 y 390×844.

## Validación ejecutada

Las pruebas usan exclusivamente datos sintéticos, HTTP/socket simulados y un arnés de MediaStream/ZXing en `tests/`. No se realizaron movimientos de custodia en producción.

Resultados finales:

- `pnpm --dir LaundryWeb lint`: sin errores de TypeScript.
- `pnpm --dir LaundryWeb test`: 123 pruebas unitarias aprobadas, sin fallos.
- `pnpm --dir LaundryWeb build`: compilación de producción completada.
- `pnpm --dir LaundryWeb exec playwright test tests/handoffs-entry.spec.cjs tests/dispatch-custody.spec.cjs --reporter=line`: 14 casos existentes aprobados.
- `pnpm --dir LaundryWeb exec playwright test tests/handoffs-redesign.spec.cjs --reporter=line`: 14 casos nuevos aprobados después de corregir el estado visual atómico.
- Ejecución final selectiva de entrada, búsqueda y conservación de contexto: 8 casos aprobados, ya incluidos en los anteriores. En total se comprobaron 28 escenarios distintos de interfaz.
- `git diff --check`: sin errores de espacios.

La cobertura incluye los tres movimientos, código QR completo, códigos con ceros iniciales, reconocimiento de solicitud manual, cancelación, retorno desde detalle, búsqueda, filtros, datos parciales, errores/reintento, tiempo real, cambio de disponibilidad, cámara ausente o denegada, streams y controles que llegan tarde, reaperturas, lecturas repetidas y no confirmación automática. También se comprobó que la cámara compartida del detalle continúa cargando el campo sin ejecutar custodia. La simulación multimedia es exclusivamente una herramienta de prueba, no una implementación alternativa en producción.

No se cambiaron endpoints, contratos del backend, reglas de custodia ni archivos de LaundryBackend, LaundryApp o LaundryDriver.

Durante la validación se detectó que guardar directamente cada cambio visual en el historial podía sobrescribir una pestaña elegida inmediatamente antes. Se corrigió con actualizaciones atómicas de estado local y persistencia posterior; la prueba de tiempo real y conservación de contexto cubre esa regresión.

## Hallazgos y límites

1. La entrada no dispone de un servicio que resuelva seis dígitos en una solicitud. Se conserva la elección y aceptación explícita por seguridad de intentos; la refactorización no inventa un identificador ni un servicio.
2. Se conserva la paginación actual: primera página de hasta 100 movimientos por etapa. Se muestra advertencia si hay más. Una búsqueda global o paginación operativa completa es una mejora independiente.
3. El alcance de permisos y sede depende de los endpoints existentes. La nueva búsqueda no sustituye la autorización. La interfaz no presume autorización por haber reconocido el formato QR.
4. El mecanismo heredado transmite `custodia` y `traspaso` en la navegación al detalle, que los retira al leerlos. No se amplió ni se almacenan esos códigos en el contexto visual. Revisar globalmente su transporte sería un cambio separado.
5. La cámara requiere HTTPS o localhost y soporte multimedia. Las pruebas controladas verifican el ciclo de vida, pero no sustituyen una comprobación con cámara física y navegador/dispositivo reales. No se dispuso de lector USB físico; Enter, pegado y QR extensos se comprobaron por automatización.
6. No se añadieron controles de cambio de cámara porque el flujo existente no selecciona dispositivos; no se presenta una opción sin implementación.
7. Se conservan las validaciones del detalle para códigos expirados, usados, bloqueados, identidad y conflictos. No se implementa una segunda validación en esta bandeja.
8. No se afirma una auditoría WCAG completa ni una prueba de permisos/custodia sobre un backend de producción.

## Evidencia visual

Capturas con datos de prueba y visor de cámara simulado; no contienen códigos reales del usuario.

- [Antes](../artifacts/handoffs/before.png)
- [Llegan a planta y validación rápida](../artifacts/handoffs/arrivals.png)
- [Salen a reparto](../artifacts/handoffs/departures.png)
- [Retiro en sede](../artifacts/handoffs/pickups.png)
- [Laptop 1366×768](../artifacts/handoffs/inbox-1366.png)
- [Pantalla pequeña](../artifacts/handoffs/inbox-390.png)
- [Modal de cámara](../artifacts/handoffs/camera.png)
- [Permiso denegado](../artifacts/handoffs/camera-denied.png)
- [Estado vacío](../artifacts/handoffs/empty.png)
- [Error de consulta](../artifacts/handoffs/error.png)
