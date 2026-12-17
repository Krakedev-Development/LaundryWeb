# Entregas: refactor de bandeja y asignación

## Resultado

Operaciones → Entregas muestra un resumen horizontal compacto y una bandeja de ancho completo. La asignación se abre bajo demanda en un modal de 880 px, con resumen de la entrega, candidatos comparables, exclusiones expandibles y confirmación fija. Se mantienen los servicios del servidor y las reglas operativas existentes.

## Diagnóstico y decisiones

La pantalla anterior concentraba consulta y asignación en dos paneles permanentes: cuatro indicadores grandes, tabla estrecha y selector de chofer que ocultaba carga y disponibilidad. La selección inicial del listado también ocupaba espacio sin una intención explícita de asignar.

Se revisaron Entregas, Despacho, Recepción y retiros, detalle de solicitud, enlaces operativos, componentes compartidos, servicios API, elegibilidad y programación del backend. El plan aplicado fue separar la carga y la presentación, sustituir el panel por un diálogo contextual, reutilizar la tarjeta y el diálogo existentes y validar los flujos sin cambiar transiciones ni contratos.

### Fuente y alcance

- Se consultan los mismos cinco estados: `READY_FOR_DELIVERY`, `DELIVERY_ASSIGNED`, `OUT_FOR_DELIVERY`, `ARRIVED_FOR_DELIVERY`, `DELIVERED`.
- Se conserva la primera página de hasta 100 solicitudes por estado, deduplicación, consultas de detalle y orden por programación/número. Solo se incluyen `HOME_HOME` con tramo `OUTBOUND` de método `DRIVER`.
- Los detalles que fallan siguen omitiéndose; ahora se informa su cantidad. También se advierte cuando el total del servidor supera la página cargada. La paginación visual es de 15 filas sobre ese conjunto, no sobre toda la base.
- La carga inicial conserva las dos consultas de choferes que ya existían: una para mapear nombres y otra para las opciones de asignación. La confirmación utiliza la lista cargada y no vuelve a pedir choferes.
- Las vistas, búsqueda y filtros operan sobre datos del servidor ya cargados; no introducen datos demo ni nuevas consultas por pulsación.

### Indicadores preservados

| Indicador | Cálculo existente, conservado |
|---|---|
| A entregar hoy | Fecha programada igual al día local del navegador, en cualquier estado cargado. |
| En ruta | `OUT_FOR_DELIVERY` más `ARRIVED_FOR_DELIVERY`. |
| Entregadas (franja hoy) | `DELIVERED` y fecha programada de hoy. No usa la fecha de confirmación. |
| En cola | Todas las filas cargadas, incluidas las entregadas. |

El resumen no cambia al filtrar. Las definiciones están disponibles en las ayudas de cada indicador; un error al actualizar identifica los valores como pertenecientes a la última consulta.

### Vistas y acciones

| Contexto | Acción |
|---|---|
| Lista, sin chofer y con franja | Asignar chofer y enlace al detalle. |
| Reprogramación oficial requerida para salida | Gestionar horario en la pestaña Operación del detalle existente. |
| Sin franja | Ver detalle e indicación del flujo de programación del cliente. |
| Chofer asignado | Validar salida en Recepción y retiros, vista Salen a reparto, con sede y solicitud contextualizadas. |
| En ruta / en domicilio | Ver seguimiento en la pestaña Logística existente. |
| Entregada | Ver detalle. |

Las pestañas Todas, Por asignar, Asignadas, En ruta y Entregadas clasifican por estado; un chofer histórico no convierte una entrega terminada en una asignación pendiente. Se conservan filtros detallados por estado y chofer, y se agrega búsqueda por solicitud, cliente o dirección. Cambiar de vista reconcilia un filtro de estado incompatible. Los filtros se conservan en la entrada del historial al navegar al detalle y regresar. No se agrega reasignación: el flujo actual de asignación de salida exige estar lista para entrega.

## Programación y reglas

La fecha se representa como fecha civil, con año y franja legible. Un dato ausente no se sustituye por la fecha actual. Se conserva del detalle real la hora final de la franja y el objeto `scheduling`, que antes se descartaban al mapear la fila.

“Franja transcurrida” es una indicación visual cuando existen fecha válida, hora final válida y zona horaria del servidor o de la configuración. Se compara con la hora actual de esa zona. No se muestra en entregas completadas ni se infiere con una zona inválida o desconocida. Su reloj se actualiza una vez por minuto sin peticiones de red.

“Reprogramación requerida” usa exclusivamente `scheduling.requiresReschedule` y el tramo `OUTBOUND` incluido en `expiredLegs`. Es independiente de la advertencia visual; no se crean bloqueos por una comparación local. La validación final permanece en el servidor.

**Hallazgos independientes conservados:** el día de los indicadores sigue siendo el del navegador; la advertencia de franja usa la zona configurada/servidor. Pueden diferir cerca de medianoche. “En cola” sigue incluyendo entregadas. La fuente no incorpora canceladas ni incidencias fuera de los cinco estados anteriores. Cambiar esas definiciones o ampliar la paginación remota sería otra modificación funcional.

## Asignación y datos geográficos

- Se mantiene `deliveryDriverOptions` y su `eligibilityReasons`: disponibilidad, sede y capacidad cuando la política activa el límite. La ausencia de GPS no excluye por sí sola.
- Se consulta el endpoint existente de candidatos con tramo `OUTBOUND` al abrir la asignación. Su orden se aplica a los candidatos localmente elegibles igual que antes; no se sustituyen estas reglas por las de recogida ni se inventan exclusiones por zona.
- La tarjeta presenta estimaciones y recomendación solo cuando las suministra ese resultado. La distancia corresponde al destino de entrega. No se calcula una ruta nueva en frontend ni se agrega un mapa decorativo.
- El backend existente obtiene aproximaciones y refina candidatos con rutas Mapbox cuando están disponibles. El frontend conserva sus valores, incluidos recorridos largos, sin corregirlos con constantes.
- Si falla la consulta de estimaciones se informa y se mantiene el respaldo previo de elegibilidad, sin distancias, tiempos ni recomendaciones ficticias. Un valor ausente no se convierte en cero.
- La capacidad visible procede del resultado del servidor o de la política configurada; no se agrega un máximo fijo visual. El valor de respaldo de la regla de elegibilidad existente permanece intacto.
- Las tarjetas reutilizan iniciales e iconos del sistema, controles radio nativos, selección visible y detalles expandibles. Los excluidos no tienen controles seleccionables y muestran los motivos existentes.
- La sede del resumen se muestra solo cuando puede obtenerse de los choferes cargados de esa sede. No se agregan teléfonos ni datos personales innecesarios.

La única escritura continúa siendo `POST /orders/:id/assign` con `leg: OUTBOUND`, `driverId` y `expectedVersion` actual. El éxito reemplaza la fila con la respuesta real. No cambia manualmente la disponibilidad del chofer, la custodia, la salida a ruta ni la confirmación de entrega. No se modificaron LaundryBackend, LaundryApp, LaundryDriver ni permisos por rol.

## Componentes y robustez

| Archivo | Responsabilidad |
|---|---|
| `src/features/deliveries/DeliveriesPage.tsx` | Composición, contexto de navegación, apertura explícita del modal y resumen. |
| `useDeliveries.ts` | Carga, actualización manual y tiempo real; preservación de filas ante error y descarte de respuestas superadas. |
| `DeliveryInbox.tsx` | Vistas, búsqueda, filtros, paginación, alcance y acciones contextuales. |
| `presentation.ts` | Clasificación, indicadores, filtros, fechas y advertencia temporal. |
| `DeliverySchedule.tsx` / `DeliveryStatusBadge.tsx` | Presentación consistente de programación y estado. |
| `useDeliveryCandidates.ts` | Orden remoto sobre elegibilidad existente y descarte de respuestas de otra solicitud o revisión. |
| `DeliveryAssignmentModal.tsx` | Selección, resumen, exclusiones y confirmación con manejo recuperable de errores. |
| `deliveries.css` | Distribución adaptable de bandeja, indicadores y modal. |
| `src/components/common/DriverCandidateCard.tsx` / `driverCandidate.css` | Tarjeta reutilizada por Despacho y Entregas; estilos extraídos de Despacho, destino y estimaciones opcionales. |
| `src/services/api/deliveriesApi.ts` | Metadatos opcionales de programación y alcance; conserva endpoints y reglas. |

El diálogo usa `Modal` compartido, foco contenido, Escape, restauración de foco y movimiento reducido. Su cuerpo se desplaza y el footer permanece disponible. La selección no es automática. Una actualización conserva el candidato válido; si deja de ser elegible se limpia y explica el motivo. Una entrega que cambia de etapa deja de poder confirmarse. Una referencia síncrona evita doble envío y cierre durante la confirmación; un conflicto conserva selección y contexto para recuperación. Las respuestas antiguas no se reutilizan al cambiar o cerrar la entrega.

## Verificación

Las pruebas del navegador usan fixtures HTTP y reloj controlado exclusivamente en los tests. Las capturas siguientes son de esos escenarios y no contienen datos reales de clientes. La aplicación utiliza los servicios reales existentes.

Pruebas incorporadas:

- `tests/deliveries-presentation.test.cjs`: cinco casos de indicadores, vistas, filtros, fechas, zona horaria y distinción de reprogramación.
- `tests/deliveries-redesign.spec.cjs`: dieciséis escenarios de bandeja/modal, teclado/foco, filtros, acciones existentes, paginación, errores, conflictos, doble clic, respuestas tardías, capacidad/exclusiones, tiempo real, alcance parcial y responsive.
- `tests/deliveries-server.spec.cjs`: siete casos existentes adaptados a la apertura y confirmación contextual; conserva la comprobación de no volver a consultar choferes tras asignar.
- `tests/dispatch-board.spec.cjs`: regresión del módulo que comparte la tarjeta de candidato.

Se revisan tamaños de 1920, 1440, 1366, 1024, 768 y 390 px, con sidebar expandido y mini, sin desbordamiento horizontal de página y con acciones visibles en el modal. No se ha validado una asignación con credenciales reales, GPS físico ni un recorrido en producción.

Resultados:

- `pnpm lint`: TypeScript sin errores.
- `pnpm test`: 128 pruebas aprobadas, ninguna omitida ni fallida.
- `pnpm build`: correcto; advertencia de tamaño de chunks grandes, sin error de compilación.
- `pnpm exec playwright test tests/deliveries-redesign.spec.cjs tests/dispatch-board.spec.cjs --reporter=line`: 26 pruebas aprobadas (16 de Entregas y 10 de Despacho).
- `pnpm exec playwright test tests/deliveries-server.spec.cjs --reporter=line`: 7 pruebas aprobadas. Total de interfaz verificado: 33 casos.

## Evidencia visual

- [Antes](../artifacts/deliveries/before.png)
- [Bandeja a 1366 px](../artifacts/deliveries/inbox-1366.png)
- [Modal a 1366 px](../artifacts/deliveries/modal-1366.png)
- [Bandeja móvil](../artifacts/deliveries/inbox-390.png)
- [Modal móvil](../artifacts/deliveries/modal-390.png)
- [Sin choferes elegibles](../artifacts/deliveries/no-candidates.png)
- [Sin entregas](../artifacts/deliveries/empty.png)
- [Error de consulta](../artifacts/deliveries/error.png)
