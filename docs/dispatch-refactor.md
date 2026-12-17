# Despacho: bandeja de recogidas y modal contextual

Fecha: 14 de diciembre de 2026.

## Diagnóstico y plan aplicado

La implementación encontrada concentraba consulta de la cola, selección, candidatos, cálculo del recorrido y mutación en `DispatchPage.tsx`. Montaba el mapa al entrar, preseleccionaba la primera solicitud y colocaba los candidatos y el botón de asignación debajo del mapa. No tenía búsqueda ni filtros. Las respuestas de candidatos no exponían una identidad de consulta a la vista y la confirmación carecía de un bloqueo síncrono para clics repetidos.

Se separó la consulta de la cola del proceso de asignación: primero bandeja, después modal contextual. Se reutilizaron el diálogo nativo compartido, Leaflet, los controles, los servicios HTTP y la suscripción existente. No se añadieron dependencias, sockets ni polling.

La implantación siguió estas etapas: tabla y búsqueda; modal y resumen; traslado del mapa; candidatos y formatos; confirmación y concurrencia; pruebas de integración y comparación visual. Los principales riesgos eran dimensiones del mapa al abrir, reutilización de respuestas al cambiar de solicitud y cambios en componentes compartidos.

## Cambios y responsabilidades

| Archivo | Responsabilidad |
|---|---|
| `src/features/dispatch/DispatchPage.tsx` | Coordina bandeja, apertura, cierre y enlaces `?pedido=`. Conserva la redirección de solicitudes listas para entrega a Entregas. |
| `src/features/dispatch/useDispatchQueue.ts` | Consulta y refresca la cola con los criterios anteriores; descarta respuestas de sincronizaciones superadas; reutiliza `useOrderStatusRealtime`. |
| `src/features/dispatch/PendingPickupTable.tsx` | Tabla de ancho completo, búsqueda por identificador/cliente/zona y filtros secundarios de sede/prioridad. Conserva filtros al cerrar o confirmar. |
| `src/features/dispatch/DriverAssignmentModal.tsx` | Resumen, selección manual, orden visual, mapa contextual, footer y mutación existente. |
| `src/features/dispatch/dispatch.css` | Distribución de dos columnas, scroll interno, modal de hasta 1440 px y adaptación a pantalla completa en móvil. Sustituye el diseño permanente de paneles. |
| `src/features/dispatch/presentation.ts` | Fecha/franja informada y etiquetas de prioridad. |
| `src/shared/logisticsPresentation.ts` | Formatos de duración y distancia, sin recalcular valores. |
| `src/components/common/DriverCandidateCard.tsx` | Candidato compacto con iniciales, estado, llegada, distancia, carga, recomendación y detalles. |
| `src/components/maps/useDriverCandidates.ts` | Conserva consultas y respaldo local existentes; identifica el ámbito de cada respuesta y expone capacidad recibida/configurada. |
| `src/components/maps/BaseMap.tsx` | Modo compacto opcional, controles agrupados, coordenadas secundarias, leyenda contextual y marcador seleccionado. Conserva el comportamiento por defecto de los demás mapas. |
| `src/shared/ui/Modal.tsx` | Dos clases opcionales para adaptar dimensiones y cuerpo; incluye `summary` en la contención de foco. |
| `src/components/common/PageHeader.tsx`, `src/components/layout/TopBar.tsx` | Alojamiento de acciones de página junto al título institucional. |
| `src/types/index.ts`, `src/services/api/ordersApi.ts` | Metadatos opcionales `pickupSource`, informados exclusivamente por el tramo real de recogida. Los campos operativos anteriores siguen intactos. |
| `src/services/api/driversApi.ts` | Metadato `location.reported`: ambas coordenadas llegaron del servidor. No cambia estado, carga ni elegibilidad. |
| `src/services/geo/DispatchService.ts` | Únicamente amplía el tipo de candidato con capacidad opcional para presentación; el algoritmo permanece igual. |
| `tests/dispatch-board.spec.cjs`, `tests/dispatch-presentation.test.cjs` | Validación del nuevo flujo y de la procedencia/formato de sus datos. |
| `tests/dispatch-server.spec.cjs`, `tests/operations-ui.spec.cjs`, `tests/realtime-orders.spec.cjs` | Adaptación de pruebas existentes a apertura contextual, confirmación y textos nuevos. |

No se eliminaron componentes compartidos. Los nuevos componentes se limitan a bandeja, modal y hook de cola. No se dividieron campos triviales en componentes adicionales. El diseño no contiene fotos genéricas, imágenes generadas ni emojis.

## Flujo y protección de las reglas

- La cola sigue consultando solicitudes `CONFIRMED` y aplicando el predicado previo: estado confirmado o etapa `PICKUP_PENDING` sin reprogramación pendiente.
- La tabla filtra únicamente esa cola; los filtros no amplían elegibilidad. El contador muestra la cola completa y el pie el subconjunto visible.
- El mapa y la evaluación de candidatos solo se montan al abrir una asignación. Un enlace válido `?pedido=` abre su modal; una cola vacía no abre ninguno.
- Se conserva `GET /orders/:id/driver-candidates?leg=INBOUND` para identificadores UUID y el respaldo local preexistente. No se modificaron zonas, capacidad, pesos, disponibilidad ni ranking.
- La recomendación continúa siendo el primer candidato del orden original. Ordenar visualmente por llegada, distancia o carga no recalcula recomendación ni selecciona un chofer.
- Se conserva `POST /orders/:id/assign` con `leg: INBOUND`, `driverId` y `expectedVersion`. El backend sigue validando concurrencia, permisos y reglas definitivas.
- No se cambia el estado del chofer desde la asignación. En particular, seleccionar o confirmar no lo pone en servicio.
- La asignación solo actualiza datos tras respuesta exitosa del servidor. Entonces se cierra el modal, se conserva la búsqueda y se refresca la cola. La actualización confirmada respeta el mismo predicado de permanencia en la cola.
- Un error mantiene el modal abierto y conserva un candidato todavía válido. Los errores se muestran junto a la confirmación. Un ref bloquea clics repetidos y Escape/cierre quedan deshabilitados mientras se procesa.
- Refrescar conserva la solicitud abierta y la selección válida. Si desaparece la solicitud, el modal mantiene el contexto con una advertencia y confirmación bloqueada. Si el chofer queda excluido se limpia la selección y se muestra el motivo recibido.
- La generación de sincronización, el ámbito de candidatos y la cancelación del recorrido evitan reutilizar respuestas antiguas. Cerrar desmonta mapa y candidatos y limpia sus efectos. No hay más de una instancia de mapa por modal.
- Entregas, reprogramación, custodia, auditoría, permisos y LaundryDriver conservan sus responsabilidades y contratos.

## Tiempo, distancia, capacidad y procedencia

`etaSeconds` es la duración estimada de llegada; 406 minutos se presentan como **6 h 46 min**. No se transforma una duración en una hora confirmada de llegada.

`distanceMeters` es la distancia estimada hasta la recogida. `detourMeters` es el desvío adicional estimado al incorporar esa parada y aparece en el detalle. El recorrido dibujado se obtiene por separado mediante `routingService.getRoute`; su geometría no se presenta como si fuera la misma métrica del ranking.

El backend (`LaundryBackend/src/orders/driver-candidates.util.ts`) estima distancia directa con su factor vial y duración con la velocidad urbana existente de 25 km/h. Su ranking combina los criterios existentes de recorrido, zona, carga y disponibilidad. El respaldo local usa la matriz del proveedor geográfico. No se alteraron estas fórmulas ni se añadieron umbrales de distancia o tiempo.

La carga usa `activeStopsCount` (el backend informa tramos activos) o el conteo actual del chofer. La capacidad máxima procede de `maxOrders` recibido o de una política configurada en el respaldo local. La nueva tarjeta no inventa un límite de ocho. La barra es únicamente visual y no determina elegibilidad.

Los valores no finitos, negativos o ausentes se muestran como **Sin estimación**; cero sigue siendo cero. Fechas y unidades se presentan con configuración `es-EC`. No se dibujan recorridos marcados como simulados ni puntos de recogida procedentes de coordenadas predeterminadas.

## Accesibilidad y adaptación

Se reutiliza `dialog.showModal()` con título y descripción asociados, fondo bloqueado, foco inicial, contención de Tab/Shift+Tab, cierre con Escape y restauración al origen. Las tarjetas usan radios nativos, foco visible e indicador de selección. El footer anuncia la selección y permanece fuera del área de scroll. En móvil el diálogo usa la pantalla completa y un único cuerpo desplazable; en escritorio se desplaza la lista de candidatos manteniendo mapa y footer visibles.

La tabla se transforma en filas etiquetadas en anchos pequeños. La navegación lateral y los logos oficiales permanecen intactos. El perfil continúa únicamente en el sidebar.

## Validación

Comandos ejecutados: `pnpm lint`, `pnpm test`, `pnpm build` y Playwright sobre Despacho, asignación con servidor simulado, operaciones y actualizaciones de pedidos en tiempo real. Los datos sintéticos y las interceptaciones HTTP pertenecen exclusivamente a `tests/`; el producto conserva sus servicios reales.

La matriz cubre búsqueda/filtros, estados vacíos y error, apertura contextual, cancelación y foco, uno/varios/cero candidatos, orden visual, teclado, capacidad, GPS/agenda ausentes, recorrido no disponible, cierre repetido, respuestas tardías, cambios de elegibilidad, solicitud retirada, éxito, conflicto, doble clic y estado del chofer tras asignar. Las resoluciones comprobadas son 1920×1080, 1440×900, 1366×768, 1024×768, 768×1024 y 390×844, además del sidebar mini.

Resultados finales:

- `pnpm --dir LaundryWeb lint`: aprobado, sin errores de TypeScript.
- `pnpm --dir LaundryWeb test`: 120 pruebas aprobadas, 0 fallos.
- `pnpm --dir LaundryWeb build`: compilación de producción completada.
- Playwright: ejecución principal de 21 casos aprobada; ejecución final de 8 casos aprobada, con 4 comprobaciones repetidas sobre la tarjeta compactada y el mapa. En total, 25 escenarios distintos aprobados.
- La regresión compartida incluyó logística y responsive del detalle, teclado/footer de reprogramación y perfil exclusivo del sidebar.
- `git diff --check`: sin errores de espacios.

Se adaptaron las pruebas antiguas que esperaban radios en la pantalla principal al nuevo inicio mediante «Asignar», y sus aserciones a «Confirmar asignación» y «Sin estimación». Se amplió la espera de carga inicial de la nueva fixture a 15 segundos para la transformación inicial de Vite; una ejecución simultánea con el build había excedido la espera anterior de 5 segundos. La prueba de recorrido detectó la marca histórica de simulación retenida al recibir GPS: el nuevo metadato de coordenadas reportadas resuelve su presentación y tiene cobertura unitaria.

No se modificaron archivos de LaundryBackend, LaundryApp ni LaundryDriver.

## Hallazgos independientes y límites

1. El adaptador general de pedidos conserva coordenadas de Guayaquil, el texto «Hoy» y una franja por defecto como respaldos históricos. No se cambió ese modelo operativo en este refactor; el nuevo `pickupSource` permite distinguir lo informado de lo rellenado. Retirar esos respaldos globalmente requiere revisar los demás consumidores por separado.
2. El adaptador de choferes conserva capacidad, ubicación y marca de simulación del modelo anterior en algunos casos. La vista usa capacidad recibida/configurada y coordenadas reportadas; no convierte esos respaldos en datos confirmados.
3. El backend utiliza estimaciones aproximadas para el ranking y el proveedor puede devolver otra distancia para el recorrido. Valores altos no se clasifican como inválidos ni se bloquean mediante reglas nuevas. Revisar la calidad del cálculo sería un cambio funcional independiente.
4. Se conserva el respaldo local de candidatos cuando falla la consulta remota. Las comprobaciones finales del servidor continúan siendo obligatorias.
5. Las pruebas HTTP, rutas y sockets son simulados. No se realizaron asignaciones en producción ni se verificó GPS de un teléfono real. No se afirma una medición de rendimiento de producción ni una auditoría WCAG completa.

## Evidencia visual

Capturas con datos de prueba; los nombres no corresponden a información personal real del usuario.

- [Antes: pantalla encontrada](../artifacts/dispatch/before.png)
- [Después: bandeja principal](../artifacts/dispatch/inbox.png)
- [Modal, varios candidatos y selección](../artifacts/dispatch/modal-1440.png)
- [Laptop 1366×768](../artifacts/dispatch/modal-1366.png)
- [Pantalla pequeña](../artifacts/dispatch/modal-390.png)
- [Sin candidatos](../artifacts/dispatch/no-candidates.png)
