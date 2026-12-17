# Integración Glacier + Pistachio y UX de Operaciones

## Alcance

Integración preparada en `integration/glacier-operations-ux`, desde `test/e2e-no-payments` (`f45de6b`), incorporando `origin/style/web-glacier-pistachio` (`a348e9c`). La rama de trabajo original se conserva como referencia anterior. No se publica ni integra el resultado en ella automáticamente.

Se incorpora la identidad visual de la rama entrante: tokens Glacier + Pistachio, escalas semánticas, superficies, sombras, degradados, controles, sidebar, header, dashboard, mapas, pantallas y transiciones de acceso/salida. Se conserva la arquitectura vigente de los módulos de Operaciones y sus servicios reales.

La revisión previa con `git merge-tree` identificó seis conflictos. Se realizó la integración sin commit automático para resolverlos y validar el resultado antes de cerrarla.

## Resolución de conflictos

| Archivo | Decisión |
|---|---|
| `DriverCandidateCard.tsx` | Conservar la tarjeta vigente compartida, radios nativos, iniciales, métricas opcionales, destino recogida/entrega y detalles. Aplicar paleta en avatar, bordes, selección, hover y sombras. No recuperar la tarjeta anterior. |
| `TopBar.tsx` | Incorporar estilos entrantes conservando `page-header-actions`, necesario para las acciones contextualizadas mediante portal. Mantener notificaciones, título y navegación actuales. |
| `BaseMap.tsx` | Conservar modo compacto, leyenda contextual, coordenadas expandibles, controles de zoom, ajuste explícito de ruta y etiqueta GPS. Incorporar colores de rutas, selección y leyenda de la rama visual. |
| `DeliveriesPage.tsx` | Conservar composición refactorizada, hooks y bandeja; trasladar el tratamiento visual de la tabla antigua a `DeliveryInbox` mediante su CSS actual. |
| `DispatchPage.tsx` | Conservar la bandeja refactorizada y apertura contextual del modal; adaptar estilos en el CSS y tarjeta compartida, sin reintroducir el listado anterior. |
| `Modal.tsx` | Conservar props y lógica vigente: clases por módulo, foco, Escape, movimiento reducido, guardado y footer. Incorporar backdrop, sombra y cierre visual nuevos. Mantener cabecera azul, texto claro y ausencia de borde exterior blanco según los ajustes explícitos del usuario. |

## Adaptaciones sobre componentes nuevos

La rama visual partía de una versión anterior de Entregas y Despacho. Sus cambios se han trasladado a las estructuras actuales, sin reemplazarlas:

- `deliveries.css`: superficies y resumen compacto con sombra del tema; encabezados de tabla con degradado azul hielo y hover del tema.
- `dispatch.css`: mismo tratamiento en la bandeja vigente, manteniendo dimensiones del mapa y modal.
- `handoffs.css`: superficies y tablas de Recepción y retiros con la misma paleta, conservando escáner, pestañas, filtros y categorías de custodia.
- `driverCandidate.css`: sombreado y hover compartidos sin alterar selección, elegibilidad o interacción por teclado.
- `modalHeader.css`: subtítulos con el token azul claro de la paleta. Se mantienen azul oscuro y texto blanco; no se incorpora la cabecera clara propuesta por la rama visual porque el usuario solicitó expresamente cabeceras azules sin contorno blanco.

Los módulos de Solicitudes, detalle, Planta, Transferencias e Incidencias reciben los cambios visuales entrantes sobre su estructura vigente, además de los tokens y controles compartidos. Los archivos combinados automáticamente también forman parte de la revisión.

## Comportamiento preservado

- Bandejas completas y asignación mediante modales contextuales.
- Clasificación, indicadores, búsquedas, filtros, paginación y contexto de navegación de Operaciones.
- Candidatos, reglas de elegibilidad, orden del servidor, capacidad, sede y manejo de GPS ausente.
- Datos reales, endpoints y payloads vigentes; no se agregan fixtures a la aplicación.
- Reprogramación oficial diferenciada del aviso informativo por franja transcurrida.
- Custodia, validación de salida, seguimiento y confirmación de entrega mediante sus flujos existentes.
- Manejo de respuestas tardías, errores, doble confirmación y cambios de disponibilidad.
- Cambios de ubicación real incorporados previamente desde `feature/real-device-location`.
- Perfil únicamente en sidebar y logos oficiales existentes.

No se modifican servicios API ni hooks de Operaciones respecto de `f45de6b`. La rama entrante sí incorpora transiciones de autenticación: lavadora en el ingreso y burbujas al salir. Sus stores omiten esas transiciones cuando está activo `prefers-reduced-motion`; el layout incorpora la entrada visual conservando el router y contenedor de páginas existentes.

## Validación

- `pnpm lint`: TypeScript correcto.
- `pnpm test`: 128 pruebas aprobadas.
- `pnpm build`: compilación correcta; advertencia de chunks grandes.
- Interfaz: 78 casos distintos verificados, incluyendo las repeticiones aisladas descritas debajo. Cubren Entregas, Despacho, Recepción y retiros, Planta, Incidencias, política de horarios, sidebar, acceso/salida, detalle y reprogramación.

Ejecuciones de Playwright:

| Grupo | Resultado |
|---|---|
| `deliveries-redesign`, `dispatch-board`, `handoffs-redesign`, `sidebar`, `plant-process`, `plant-list-server`, `incidents-server`, `expired-schedule-settings` | 57/60 inicialmente; dos errores de trazas compartidas y una prueba con selector antiguo. Los tres casos aprobaron al repetirlos de forma aislada. |
| `request-detail-redesign`, `rescheduling-modal`, `login` | 17/18 inicialmente; error de traza compartida en el caso restante, aprobado al repetirlo. |
| Repetición de login vacío, métricas/teclado de Despacho y responsive de Entregas con las nuevas comprobaciones visuales | 3/3 aprobados, con `--output=test-results/glacier-recheck`. |
| Registro y retención de incidencia con los selectores vigentes | 1/1 aprobado, con `--output=test-results/glacier-incident`. |
| Cámara sin soporte multimedia y alternativa manual | 1/1 aprobado, con `--output=test-results/glacier-handoff`. |

Se actualizaron dos comprobaciones existentes para validar la interfaz refactorizada: el botón `Registrar` sin prefijo y el estado/retención de incidencia en elementos separados de la misma tarjeta. Se reforzó la prueba responsive de Entregas para esperar el margen final del sidebar antes de capturar y comprobar la cabecera azul y el borde exterior de cero píxeles.

Durante la ejecución inicial, dos procesos de Playwright compartieron la carpeta de resultados y produjeron errores `ENOENT` al guardar trazas en tres casos. Los casos afectados se repitieron con carpetas aisladas. La prueba antigua de Incidencias también se repitió con los selectores vigentes, verificando ambos POST, el rechazo recuperable y la retención. No se alteraron reglas del producto para hacer pasar estas comprobaciones.

## Evidencia visual

- [Entregas en escritorio](../artifacts/deliveries/inbox-1366.png)
- [Asignación de entrega en móvil](../artifacts/deliveries/modal-390.png)
- [Asignación de recogida y mapa compacto](../artifacts/dispatch/modal-1366.png)
- [Recepción y retiros en escritorio](../artifacts/handoffs/inbox-1366.png)
- [Recepción y retiros en móvil](../artifacts/handoffs/inbox-390.png)

Los tests de interfaz utilizan fixtures autorizados exclusivamente dentro de las pruebas. Las capturas no representan clientes ni asignaciones reales en producción.
