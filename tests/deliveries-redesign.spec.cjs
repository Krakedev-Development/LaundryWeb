const { test, expect } = require('./support/fixtures.cjs');
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};
const ids = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
  '55555555-5555-4555-8555-555555555555',
];
const statuses = [
  'READY_FOR_DELIVERY',
  'DELIVERY_ASSIGNED',
  'OUT_FOR_DELIVERY',
  'ARRIVED_FOR_DELIVERY',
  'DELIVERED',
];
const driver = (
  id,
  name,
  status = 'AVAILABLE',
  facilityId = 'f1',
  load = 1,
) => ({
  id,
  userId: `user-${id}`,
  name,
  status,
  facilityId,
  facilityName: facilityId === 'f1' ? 'Sede de prueba' : 'Otra sede',
  email: `${id}@example.test`,
  phone: null,
  vehicle: 'VAN',
  plate: null,
  latitude: null,
  longitude: null,
  locationAt: null,
  activeLegsCount: load,
});
const record = (id, number, status, date = '2026-12-16') => ({
  id,
  number,
  status,
  mode: 'HOME_HOME',
  facilityId: 'f1',
  paymentStatus: 'PAID',
  pricingStatus: 'FINAL',
  pricingModel: 'FIXED',
  total: '20',
  version: 8,
  createdAt: '2026-12-15T12:00:00Z',
  customer: { user: { name: `Cliente Prueba ${number}` } },
  items: [],
  events: [],
  scheduling: {
    timezone: 'America/Guayaquil',
    requiresReschedule: false,
    expiredLegs: [],
    cutoffMinutes: 0,
  },
  legs: [
    {
      id: `leg-${id}`,
      kind: 'OUTBOUND',
      method: 'DRIVER',
      status:
        status === 'DELIVERED'
          ? 'COMPLETED'
          : ['OUT_FOR_DELIVERY', 'ARRIVED_FOR_DELIVERY'].includes(status)
            ? 'IN_PROGRESS'
            : 'SCHEDULED',
      addressText: `Dirección de prueba ${number}`,
      latitude: -2.1,
      longitude: -79.9,
      scheduledDate: date,
      slotId: `slot-${id}`,
      slot: {
        id: `slot-${id}`,
        date,
        startTime: '16:00',
        endTime: '18:00',
        capacity: 8,
        reservedCount: 1,
      },
      driverId: status === 'READY_FOR_DELIVERY' ? null : 'd1',
    },
  ],
});
async function setup(page, options = {}) {
  await page.clock.setFixedTime(new Date('2026-12-16T15:00:00Z'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const state = {
    orders: options.empty
      ? []
      : statuses.map((s, i) =>
          record(ids[i], 3001 + i, s, i === 0 ? '2026-12-15' : '2026-12-16'),
        ),
    drivers: [
      driver('d1', 'Chofer Uno', 'AVAILABLE', 'f1', 2),
      driver('d2', 'Chofer Dos', 'ON_SERVICE', 'f1', 1),
      driver('off', 'Chofer Desconectado', 'OFFLINE'),
      driver('other', 'Chofer Otra Sede', 'AVAILABLE', 'f2'),
    ],
    calls: [],
    listCalls: 0,
    driverCalls: 0,
    rankCalls: [],
    rankFail: false,
    rankDelay: {},
    rankById: {},
    failAssign: '',
    assignDelay: 0,
    failList: false,
    listDelay: 0,
    partial: false,
    missingDetail: '',
  };
  if (options.many)
    state.orders = Array.from({ length: 20 }, (_, i) =>
      record(`many-${i}`, 4000 + i, 'READY_FOR_DELIVERY'),
    );
  if (options.noSlot) {
    state.orders[0].legs[0].slotId = null;
    state.orders[0].legs[0].slot = null;
  }
  if (options.officialReschedule)
    state.orders[0].scheduling = {
      timezone: 'America/Guayaquil',
      requiresReschedule: true,
      expiredLegs: ['OUTBOUND'],
      cutoffMinutes: 0,
    };
  if (options.secondReady)
    state.orders.push(record('another-ready', 3099, 'READY_FOR_DELIVERY'));
  const candidates = () =>
    state.drivers
      .filter((d) => ['d1', 'd2'].includes(d.id))
      .map((d, i) => ({
        driverId: d.id,
        name: d.name,
        status: d.status,
        eligible: true,
        gpsFresh: false,
        etaSeconds: i ? null : 24360,
        distanceMeters: i ? null : 419400,
        detourMeters: i ? null : 347600,
        routeFit: i ? 'GPS_PENDING' : 'DIRECT',
        maxOrders: 8,
        activeStopsCount: d.activeLegsCount,
        score: 1 - i / 10,
        reasons: ['Zona y sede autorizadas'],
      }));
  await page.route(
    /\/api\/v1\/(orders|drivers)(\/[^?]*)?(\?.*)?$/,
    async (route) => {
      const req = route.request(),
        url = new URL(req.url()),
        path = url.pathname.replace(/^.*\/api\/v1/, '');
      if (req.method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers: cors });
      const json = (body, status = 200) =>
        route.fulfill({
          status,
          headers: cors,
          contentType: 'application/json',
          body: JSON.stringify(body),
        });
      if (path === '/drivers') {
        state.driverCalls++;
        return json(state.drivers);
      }
      if (path === '/orders') {
        state.listCalls++;
        const data = state.orders.filter(
            (o) => o.status === url.searchParams.get('status'),
          ),
          fail = state.failList;
        if (state.listDelay)
          await new Promise((resolve) => setTimeout(resolve, state.listDelay));
        return fail
          ? json({ message: 'Servidor de prueba no disponible' }, 503)
          : json({
              page: 1,
              pageSize: 100,
              total: data.length + (state.partial ? 100 : 0),
              data,
            });
      }
      const id = path.split('/')[2];
      if (path.endsWith('/driver-candidates')) {
        state.rankCalls.push({ id, leg: url.searchParams.get('leg') });
        const body = {
          candidates: state.rankById[id] ?? candidates(),
          excluded: [],
        };
        if (state.rankDelay[id])
          await new Promise((resolve) =>
            setTimeout(resolve, state.rankDelay[id]),
          );
        return state.rankFail
          ? json({ message: 'Estimaciones de prueba no disponibles' }, 503)
          : json(body);
      }
      if (path.endsWith('/assign')) {
        const body = req.postDataJSON();
        state.calls.push(body);
        if (state.assignDelay)
          await new Promise((resolve) =>
            setTimeout(resolve, state.assignDelay),
          );
        if (state.failAssign) return json({ message: state.failAssign }, 409);
        const order = state.orders.find((o) => o.id === id);
        order.status = 'DELIVERY_ASSIGNED';
        order.version++;
        order.legs[0].driverId = body.driverId;
        return json(order, 201);
      }
      if (path.endsWith('/handoffs')) return json([]);
      const order = state.orders.find((o) => o.id === id);
      if (state.missingDetail === id)
        return json({ message: 'Detalle no disponible' }, 503);
      return order ? json(order) : json({ message: 'No existe' }, 404);
    },
  );
  await page.goto('/operations/deliveries', { waitUntil: 'domcontentloaded' });
  await expect(
    page.getByRole('button', { name: 'Actualizar', exact: true }),
  ).toBeEnabled({ timeout: 15000 });
  return {
    state,
    open: async (number = options.many ? 4019 : 3001) => {
      await page
        .getByRole('button', {
          name: `Asignar chofer a SOL-${number}`,
          exact: true,
        })
        .click();
      await expect(
        page.getByRole('dialog', { name: 'Asignar chofer de entrega' }),
      ).toBeVisible();
    },
  };
}
const confirm = (page) =>
  page.getByRole('button', { name: 'Confirmar asignación', exact: true });
test.use({ viewport: { width: 1440, height: 900 } });

test('bandeja de ancho completo, métricas preservadas y modal contextual sin preselección', async ({
  page,
}) => {
  const { state, open } = await setup(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(state.rankCalls).toHaveLength(0);
  await expect(page.locator('[aria-label="Resumen operativo"] [data-metric-value] > .sr-only')).toHaveText(['4', '2', '1', '5']);
  await expect(page.getByRole('table')).toHaveCount(1);
  await page.screenshot({
    path: 'artifacts/deliveries/inbox.png',
    fullPage: true,
  });
  await open();
  await expect(page.getByRole('radio')).toHaveCount(2);
  await expect(page.getByRole('radio').first()).not.toBeChecked();
  await expect(confirm(page)).toBeDisabled();
  await expect(page.getByText('6 h 46 min', { exact: true })).toBeVisible();
  await expect(page.getByText('419,4 km', { exact: true })).toBeVisible();
  await expect(page.getByText('2/8', { exact: true })).toBeVisible();
  expect(state.rankCalls[0]).toEqual({ id: ids[0], leg: 'OUTBOUND' });
  await page.getByRole('radio', { name: 'Chofer Uno', exact: true }).check();
  await expect(confirm(page)).toBeEnabled();
  await page.getByRole('radio').first().press('ArrowDown');
  await expect(page.getByRole('radio').nth(1)).toBeChecked();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Asignar chofer a SOL-3001' }),
  ).toBeFocused();
  expect(state.calls).toHaveLength(0);
});

test('vistas, búsqueda y filtros compatibles no repiten consultas ni alteran el resumen', async ({
  page,
}) => {
  const { state } = await setup(page);
  const calls = state.listCalls;
  await page.getByRole('tab', { name: /^Por asignar/ }).click();
  await expect(page.getByRole('table').getByText('SOL-3001')).toBeVisible();
  await expect(page.getByRole('table').getByText('SOL-3005')).toHaveCount(0);
  await page.getByLabel('Filtrar por estado').selectOption('DELIVERED');
  await expect(page.getByRole('tab', { name: /^Todas/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('table').getByText('SOL-3005')).toBeVisible();
  await page.getByRole('tab', { name: /^En ruta/ }).click();
  await expect(page.getByLabel('Filtrar por estado')).toHaveValue('ALL');
  await expect(
    page.getByRole('table').getByRole('link', { name: 'Ver seguimiento' }),
  ).toHaveCount(2);
  await page.getByRole('searchbox').fill('sin coincidencias');
  await expect(
    page.getByText('No se encontraron entregas.', { exact: true }),
  ).toBeVisible();
  expect(state.listCalls).toBe(calls);
  await expect(page.locator('[aria-label="Resumen operativo"] [data-metric-value] > .sr-only')).toHaveText(['4', '2', '1', '5']);
});

test('franja pasada es informativa; programación ausente o requerimiento oficial tienen acciones propias', async ({
  page,
}) => {
  const { state, open } = await setup(page);
  const first = page.getByRole('row').filter({ hasText: 'SOL-3001' });
  await expect(first).toContainText('15 dic 2026');
  await expect(first).toContainText('16:00–18:00');
  await expect(first).toContainText('Franja transcurrida');
  await open();
  await page.getByRole('radio').first().check();
  await expect(confirm(page)).toBeEnabled();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  state.orders[0].scheduling.requiresReschedule = true;
  state.orders[0].scheduling.expiredLegs = ['OUTBOUND'];
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await expect(first).toContainText('Reprogramación requerida');
  await expect(first.getByRole('button', { name: /Asignar/ })).toHaveCount(0);
  await expect(
    first.getByRole('link', { name: 'Gestionar horario' }),
  ).toHaveAttribute('href', `/operations/orders/${ids[0]}?tab=operation`);
  await expect(
    page
      .getByRole('row')
      .filter({ hasText: 'SOL-3005' })
      .getByText('Franja transcurrida'),
  ).toHaveCount(0);
});

test('sin franja no se abre la asignación ni se inventa programación', async ({
  page,
}) => {
  await setup(page, { noSlot: true });
  const row = page.getByRole('row').filter({ hasText: 'SOL-3001' });
  await expect(row).toContainText('Sin franja');
  await expect(row).toContainText('El cliente debe programar');
  await expect(row.getByRole('button', { name: /Asignar/ })).toHaveCount(0);
  await expect(row.getByRole('link', { name: 'Ver detalle' })).toBeVisible();
});

test('asignación confirma una vez, cierra y actualiza la fila sin cambiar estado del chofer ni pedirlo de nuevo', async ({
  page,
}) => {
  const { state, open } = await setup(page);
  await open();
  await page.getByRole('radio').first().check();
  const before = state.driverCalls;
  await confirm(page).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('row').filter({ hasText: 'SOL-3001' }),
  ).toContainText('Chofer asignado');
  expect(state.calls).toEqual([
    { leg: 'OUTBOUND', driverId: 'd1', expectedVersion: 8 },
  ]);
  expect(state.driverCalls).toBe(before);
  expect(state.drivers[0].status).toBe('AVAILABLE');
});

test('conflicto recuperable conserva selección y un doble clic no duplica asignaciones', async ({
  page,
}) => {
  const { state, open } = await setup(page);
  state.failAssign =
    'La solicitud cambió de versión. Actualiza para continuar.';
  state.assignDelay = 500;
  await open();
  await page.getByRole('radio').first().check();
  await confirm(page).evaluate((button) => {
    button.click();
    button.click();
  });
  await expect(
    page.getByRole('button', { name: 'Asignando…', exact: true }),
  ).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(
    'La solicitud cambió de versión',
  );
  await expect(page.getByRole('radio').first()).toBeChecked();
  expect(state.calls).toHaveLength(1);
  await expect(confirm(page)).toBeEnabled();
});

test('actualizar conserva candidato vigente y elimina selección cuando deja de ser elegible o cambia la entrega', async ({
  page,
}) => {
  const { state, open } = await setup(page);
  await open();
  await page.getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Actualizar candidatos' }).click();
  await expect(page.getByRole('radio').first()).toBeChecked();
  await expect(confirm(page)).toBeEnabled();
  state.drivers[0].status = 'OFFLINE';
  await page.getByRole('button', { name: 'Actualizar candidatos' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Chofer no disponible' }),
  ).toBeVisible();
  await expect(confirm(page)).toBeDisabled();
  await page.getByRole('radio', { name: 'Chofer Dos', exact: true }).check();
  state.orders[0].status = 'DELIVERY_ASSIGNED';
  state.orders[0].legs[0].driverId = 'd2';
  await page.getByRole('button', { name: 'Actualizar candidatos' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Esta entrega ya no está disponible',
  );
  await expect(confirm(page)).toBeDisabled();
});

test('respuestas antiguas de candidatos no se reutilizan al abrir otra entrega', async ({
  page,
}) => {
  const { state, open } = await setup(page, { secondReady: true });
  state.rankDelay[ids[0]] = 900;
  await open();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  state.rankById['another-ready'] = [
    {
      driverId: 'd2',
      etaSeconds: 60,
      distanceMeters: 100,
      maxOrders: 8,
      activeStopsCount: 1,
      reasons: [],
    },
  ];
  await open(3099);
  await expect(page.getByRole('radio').first()).toHaveAccessibleName(
    'Chofer Dos',
  );
  await page.waitForTimeout(1000);
  await expect(page.getByRole('radio').first()).toHaveAccessibleName(
    'Chofer Dos',
  );
  await expect(page.getByRole('radio').first()).not.toBeChecked();
  expect(state.calls).toHaveLength(0);
});

test('estimaciones fallidas conservan el respaldo actual sin inventar recomendación ni distancia', async ({
  page,
}) => {
  const { state, open } = await setup(page);
  state.rankFail = true;
  await open();
  await expect(page.getByText(/Estimaciones no disponibles/)).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(2);
  await expect(page.getByText('Recomendado por el sistema')).toHaveCount(0);
  await expect(page.getByText('419,4 km')).toHaveCount(0);
  await page.getByRole('radio').first().check();
  await expect(confirm(page)).toBeEnabled();
});

test('paginación de 15 filas y filtros se conservan al actualizar', async ({
  page,
}) => {
  const { state } = await setup(page, { many: true });
  await expect(page.getByRole('row')).toHaveCount(16);
  await page.getByRole('button', { name: /siguiente/ }).click();
  await expect(page.getByRole('row')).toHaveCount(6);
  await expect(page.getByText('Página 2 de 2')).toBeVisible();
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Actualizar', exact: true }),
  ).toBeEnabled();
  await expect(page.getByText('Página 2 de 2')).toBeVisible();
  const calls = state.listCalls;
  await page.getByRole('searchbox').fill('4019');
  await expect(page.getByText('Página 1 de 1')).toBeVisible();
  expect(state.listCalls).toBe(calls);
});

test('seguimiento y salida usan los destinos existentes y conservan contexto al regresar', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('tab', { name: /^En ruta/ }).click();
  const row = page.getByRole('row').filter({ hasText: 'SOL-3003' });
  await expect(
    row.getByRole('link', { name: 'Ver seguimiento' }),
  ).toHaveAttribute('href', `/operations/orders/${ids[2]}?tab=logistics`);
  await row.getByRole('link', { name: 'Ver seguimiento' }).click();
  await expect(
    page.getByRole('tab', { name: 'Logística', exact: true }),
  ).toHaveAttribute('aria-selected', 'true');
  await page.goBack();
  await expect(page.getByRole('tab', { name: /^En ruta/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('tab', { name: /^Asignadas/ }).click();
  await page
    .getByRole('button', { name: 'Validar salida', exact: true })
    .click();
  await expect(page).toHaveURL(/\/operations\/handoffs$/);
  await expect(
    page.getByRole('tab', { name: /Salen a reparto/ }),
  ).toHaveAttribute('aria-selected', 'true');
});

test('vacío, error de consulta y alcance parcial se muestran con significado distinto', async ({
  page,
}) => {
  const { state } = await setup(page, { empty: true });
  await expect(
    page.getByText('Sin entregas a domicilio', { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: 'artifacts/deliveries/empty.png',
    fullPage: true,
  });
  state.failList = true;
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'No se pudieron cargar las entregas',
  );
  await page.screenshot({
    path: 'artifacts/deliveries/error.png',
    fullPage: true,
  });
  state.failList = false;
  state.orders = [record(ids[0], 3001, 'READY_FOR_DELIVERY')];
  state.partial = true;
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(
    page.getByText(/La consulta carga hasta 100 solicitudes por estado/),
  ).toBeVisible();
});

test('responsive: bandeja, modal y footer sin desbordes con sidebar expandido y mini', async ({
  page,
}) => {
  const { open } = await setup(page);
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1024, 768],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator('main')).toHaveCSS(
      'margin-left',
      width >= 1024 ? '260px' : '0px',
    );
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await open();
    await page.getByRole('radio').first().check();
    await expect(confirm(page)).toBeEnabled();
    const button = await confirm(page).boundingBox(),
      modal = await page.getByRole('dialog').boundingBox();
    await expect(page.locator('dialog .modal-header-theme')).toHaveCSS(
      'background-color',
      'rgb(10, 47, 99)',
    );
    await expect(page.locator('dialog > div')).toHaveCSS(
      'border-top-width',
      '0px',
    );
    expect(button.y + button.height).toBeLessThanOrEqual(height);
    expect(modal.x).toBeGreaterThanOrEqual(0);
    expect(
      await page
        .getByRole('dialog')
        .evaluate((node) => node.scrollWidth <= node.clientWidth),
    ).toBe(true);
    if ([1440, 1366, 390].includes(width))
      await page.screenshot({
        path: `artifacts/deliveries/modal-${width}.png`,
      });
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    if (width === 1366 || width === 390)
      await page.screenshot({
        path: `artifacts/deliveries/inbox-${width}.png`,
        fullPage: true,
      });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Usar menú compacto' }).click();
  await open();
  await expect(confirm(page)).toBeVisible();
});

test('capacidad y exclusiones conservan la política existente y ningún excluido es seleccionable', async ({
  page,
}) => {
  const { state, open } = await setup(page);
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('lw_workflow_v2'));
    data.businessPolicy.enforceDriverLimit = true;
    data.businessPolicy.driverLimit = 2;
    localStorage.setItem('lw_workflow_v2', JSON.stringify(data));
  });
  await open();
  await expect(
    page.getByRole('radio', { name: 'Chofer Uno', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('radio', { name: 'Chofer Dos', exact: true }),
  ).toHaveCount(1);
  await page.getByText('Choferes no elegibles (3)', { exact: true }).click();
  await expect(
    page.getByRole('list', { name: 'Choferes no elegibles' }),
  ).toContainText('Sin capacidad disponible');
  await expect(confirm(page)).toBeDisabled();
  state.drivers[1].status = 'OFFLINE';
  await page.getByRole('button', { name: 'Actualizar candidatos' }).click();
  await expect(
    page.getByText('Sin choferes elegibles', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(confirm(page)).toBeDisabled();
  await page.screenshot({ path: 'artifacts/deliveries/no-candidates.png' });
});

test('tiempo real actualiza entrega y contadores sin perder la vista ni los filtros', async ({
  page,
}) => {
  const sockets = [];
  let connected = false;
  await page.routeWebSocket(/socket\.io/, (ws) => {
    sockets.push(ws);
    ws.send(
      '0' +
        JSON.stringify({
          sid: 'delivery-eio',
          upgrades: [],
          pingInterval: 60000,
          pingTimeout: 60000,
          maxPayload: 1e6,
        }),
    );
    ws.onMessage((message) => {
      if (String(message).startsWith('40')) {
        connected = true;
        ws.send('40{"sid":"delivery-socket"}');
      }
      if (String(message) === '2') ws.send('3');
    });
  });
  const { state } = await setup(page);
  await page.getByRole('tab', { name: /^Por asignar/ }).click();
  await page.getByRole('searchbox').fill('3001');
  await expect.poll(() => connected).toBe(true);
  state.orders[0].status = 'DELIVERY_ASSIGNED';
  state.orders[0].legs[0].driverId = 'd1';
  state.orders[0].version++;
  for (const ws of sockets)
    ws.send(
      '42' +
        JSON.stringify([
          'order:status:changed',
          {
            orderId: ids[0],
            status: 'DELIVERY_ASSIGNED',
            activeLeg: 'OUTBOUND',
            updatedAt: new Date().toISOString(),
          },
        ]),
    );
  await expect(
    page.getByText('No se encontraron entregas.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('tab', { name: /^Por asignar/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('searchbox')).toHaveValue('3001');
  await expect(page.getByRole('tab', { name: /^Asignadas/ })).toContainText(
    '(2)',
  );
});

test('un detalle no disponible se omite como antes y el alcance del resumen se informa', async ({
  page,
}) => {
  const { state } = await setup(page);
  state.missingDetail = ids[4];
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await expect(
    page.getByText(/1 detalles no estuvieron disponibles/),
  ).toBeVisible();
  await expect(page.locator('[aria-label="Resumen operativo"] [data-metric-value] > .sr-only')).toHaveText(['3', '2', '0', '4']);
  await expect(page.getByRole('table').getByText('SOL-3005')).toHaveCount(0);
});
