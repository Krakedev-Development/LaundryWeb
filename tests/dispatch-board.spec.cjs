const { test, expect } = require('./support/fixtures.cjs');
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};
const ids = [
  '11111111-1111-4111-8111-111111111111',
  '22222222-2222-4222-8222-222222222222',
];
async function setup(page, options = {}) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
  const seeded = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('lw_workflow_v2')),
  );
  const original = seeded.orders.find((o) => o.id === 'SOL-HOME-001');
  const drivers = seeded.drivers
    .filter(
      (d) =>
        d.facilityId === original.facilityId &&
        ['AVAILABLE', 'ON_SERVICE'].includes(d.status),
    )
    .slice(0, options.count ?? 2);
  const state = {
    queue: options.empty ? [] : [...ids],
    candidates: drivers.map((d, i) => ({
      driverId: d.id,
      etaSeconds: i ? 1200 : 24360,
      distanceMeters: i ? 5000 : 419400,
      detourMeters: i ? 2000 : 347600,
      routeFit: 'DIRECT',
      maxOrders: 8,
      activeStopsCount: i + 1,
      score: 1 - i / 10,
      reasons: ['Zona y sede autorizadas'],
    })),
    excluded: [],
    calls: [],
    candidateRequests: [],
    delays: {},
    byOrder: {},
    listFailure: false,
    assignFailure: '',
    assignDelay: 0,
    noLocation: options.noLocation ?? false,
  };
  const json = (route, body, status = 200) =>
    route.fulfill({
      status,
      headers: cors,
      contentType: 'application/json',
      body: JSON.stringify(body),
    });
  await page.route(/\/api\/v1\/drivers(\?.*)?$/, (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: cors })
      : json(
          route,
          drivers.map((d) => ({
            ...d,
            latitude: d.location.lat,
            longitude: d.location.lng,
            locationAt: new Date().toISOString(),
            activeLegsCount: d.activeOrders,
          })),
        ),
  );
  const record = (id) => ({
    id,
    number: ids.indexOf(id) + 3001,
    status: 'CONFIRMED',
    mode: 'HOME_HOME',
    facilityId: original.facilityId,
    paymentStatus: 'PAID',
    total: '15',
    version: 3,
    createdAt: '2026-12-14T12:00:00Z',
    items: [],
    events: [],
    legs: [
      {
        id: `leg-${id}`,
        kind: 'INBOUND',
        method: 'DRIVER',
        status: 'SCHEDULED',
        latitude: state.noLocation ? null : -2.16,
        longitude: state.noLocation ? null : -79.9,
        addressText: state.noLocation ? null : 'Dirección de prueba',
        scheduledDate: state.noLocation ? null : '2026-12-14',
        slot: state.noLocation
          ? null
          : {
              id: 'slot',
              date: '2026-12-14',
              startTime: '12:00',
              endTime: '14:00',
            },
      },
    ],
  });
  await page.route(/\/api\/v1\/orders(\/[^?]*)?(\?.*)?$/, async (route) => {
    if (route.request().method() === 'OPTIONS')
      return route.fulfill({ status: 204, headers: cors });
    const path = new URL(route.request().url()).pathname;
    const id = path.split('/')[4];
    if (path.endsWith('/driver-candidates')) {
      state.candidateRequests.push(id);
      const body = {
        candidates: state.byOrder[id] ?? state.candidates,
        excluded: state.excluded,
      };
      if (state.delays[id])
        await new Promise((resolve) => setTimeout(resolve, state.delays[id]));
      return json(route, body);
    }
    if (path.endsWith('/assign')) {
      state.calls.push(route.request().postDataJSON());
      if (state.assignDelay)
        await new Promise((resolve) => setTimeout(resolve, state.assignDelay));
      if (state.assignFailure)
        return json(route, { message: state.assignFailure }, 409);
      state.queue = state.queue.filter((value) => value !== id);
      return json(route, {
        ...record(id),
        status: 'PICKUP_ASSIGNED',
        version: 4,
      });
    }
    if (path.endsWith('/orders'))
      return state.listFailure
        ? json(route, { message: 'Error de consulta de prueba' }, 503)
        : json(route, {
            data: state.queue.map(record),
            total: state.queue.length,
            page: 1,
            pageSize: 100,
          });
    if (ids.includes(id)) return json(route, record(id));
    return json(route, { message: 'No existe' }, 404);
  });
  await page.goto('/operations/dispatch');
  await expect(
    page.getByRole('heading', {
      name: `Recogidas pendientes (${state.queue.length})`,
    }),
  ).toBeVisible({ timeout: 15000 });
  if (state.queue.length)
    await expect(
      page.getByRole('button', {
        name: 'Asignar chofer a SOL-3001',
        exact: true,
      }),
    ).toBeEnabled();
  return {
    state,
    drivers,
    open: async (number = 3001) => {
      await page
        .getByRole('button', {
          name: `Asignar chofer a SOL-${number}`,
          exact: true,
        })
        .click();
      await expect(page.getByRole('dialog')).toBeVisible();
    },
  };
}
const confirm = (page) =>
  page.getByRole('button', { name: 'Confirmar asignación', exact: true });
test.use({ viewport: { width: 1440, height: 900 } });

test('bandeja contextual: búsqueda, filtros, cierre y foco sin mutaciones', async ({
  page,
}) => {
  const { state, open } = await setup(page);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.leaflet-container')).toHaveCount(0);
  expect(state.candidateRequests).toHaveLength(0);
  await page.getByLabel('Buscar solicitud o cliente').fill('sin coincidencias');
  await expect(
    page.getByText('No se encontraron solicitudes.', { exact: true }),
  ).toBeVisible();
  await page.getByLabel('Buscar solicitud o cliente').fill('SOL-3001');
  await expect(
    page.getByRole('button', { name: /Asignar chofer a SOL-/ }),
  ).toHaveCount(1);
  await page.getByRole('button', { name: 'Filtros', exact: true }).click();
  await page.getByLabel('Prioridad', { exact: true }).selectOption('URGENT');
  await expect(
    page.getByText('No se encontraron solicitudes.', { exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar filtros' }).click();
  await open();
  await expect(confirm(page)).toBeDisabled();
  await expect(page.getByRole('radio')).toHaveCount(2);
  await expect(page.getByRole('radio').first()).not.toBeChecked();
  await expect(
    page.getByRole('heading', { name: 'Asignar chofer de recogida' }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('button', {
      name: 'Asignar chofer a SOL-3001',
      exact: true,
    }),
  ).toBeFocused();
  await expect(page.getByLabel('Buscar solicitud o cliente')).toHaveValue(
    'SOL-3001',
  );
  expect(state.calls).toHaveLength(0);
});

test('métricas, capacidad, orden visual y teclado conservan recomendación y selección', async ({
  page,
}) => {
  const { open, drivers } = await setup(page);
  await open();
  await expect(page.getByText('6 h 46 min', { exact: true })).toBeVisible();
  await expect(page.getByText('419,4 km', { exact: true })).toBeVisible();
  const recommended = page
    .locator('.dispatch-driver')
    .filter({ hasText: 'Recomendado por el sistema' });
  await expect(recommended).toContainText(drivers[0].name);
  await expect(page.getByText('1/8', { exact: true })).toBeVisible();
  await page.getByLabel('Ordenar choferes').selectOption('arrival');
  await expect(page.getByRole('radio').first()).toHaveAccessibleName(
    drivers[1].name,
  );
  await expect(recommended).toContainText(drivers[0].name);
  await page.getByRole('radio').first().check();
  await page.getByRole('radio').first().press('ArrowDown');
  await expect(page.getByRole('radio').nth(1)).toBeChecked();
  await expect(confirm(page)).toBeEnabled();
  await expect(page.locator('.dispatch-assignment-footer')).toContainText(
    drivers[0].name,
  );
  await page.getByText('Detalles del chofer', { exact: true }).nth(1).click();
  await expect(
    page.getByText('Desvío adicional estimado: 347,6 km'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(confirm(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Cerrar modal' }),
  ).toBeFocused();
});

test('confirmación exitosa cierra, actualiza cola, conserva búsqueda y no cambia estado del chofer', async ({
  page,
}) => {
  const { state, open, drivers } = await setup(page, { count: 1 });
  await page.getByLabel('Buscar solicitud o cliente').fill('SOL-3001');
  await open();
  await page.getByRole('radio').first().check();
  await confirm(page).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByText('La solicitud SOL-3001 ya tiene chofer.'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Recogidas pendientes (1)' }),
  ).toBeVisible();
  expect(state.calls).toHaveLength(1);
  expect(state.calls[0]).toEqual({
    leg: 'INBOUND',
    driverId: drivers[0].id,
    expectedVersion: 3,
  });
  await expect(page.getByLabel('Buscar solicitud o cliente')).toHaveValue(
    'SOL-3001',
  );
  expect(
    await page.evaluate(
      (id) =>
        JSON.parse(localStorage.getItem('lw_workflow_v2')).drivers.find(
          (d) => d.id === id,
        ).status,
      drivers[0].id,
    ),
  ).toBe(drivers[0].status);
});

test('error recuperable conserva modal y candidato, y doble clic solo envía una petición', async ({
  page,
}) => {
  const { state, open } = await setup(page, { count: 1 });
  state.assignFailure = 'Conflicto de versión. Actualiza la disponibilidad.';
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
  await expect(
    page.getByRole('button', { name: 'Cerrar modal' }),
  ).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(
    page.getByRole('alert').filter({ hasText: 'Conflicto de versión' }),
  ).toBeVisible();
  expect(state.calls).toHaveLength(1);
  await expect(page.getByRole('radio').first()).toBeChecked();
  await expect(confirm(page)).toBeEnabled();
});

test('actualización conserva selección vigente y explica pérdida de elegibilidad y de solicitud', async ({
  page,
}) => {
  const { state, open, drivers } = await setup(page, { count: 1 });
  await open();
  await page.getByRole('radio').first().check();
  state.queue.reverse();
  await page.getByRole('button', { name: 'Actualizar disponibilidad' }).click();
  await expect(page.getByRole('radio').first()).toBeChecked();
  await expect(confirm(page)).toBeEnabled();
  state.candidates = [];
  state.excluded = [
    {
      driverId: drivers[0].id,
      reasons: ['Capacidad completa'],
      locationAt: '',
    },
  ];
  await page.getByRole('button', { name: 'Actualizar disponibilidad' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Capacidad completa' }),
  ).toBeVisible();
  await expect(confirm(page)).toBeDisabled();
  await expect(
    page.getByText('Sin choferes disponibles', { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: 'artifacts/dispatch/no-candidates.png' });
  state.queue = state.queue.filter((id) => id !== ids[0]);
  await page.getByRole('button', { name: 'Actualizar disponibilidad' }).click();
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'Esta solicitud ya no está pendiente de asignación' }),
  ).toBeVisible();
  await expect(confirm(page)).toBeDisabled();
});

test('respuestas tardías al cerrar o cambiar solicitud no reutilizan candidatos ni rutas', async ({
  page,
}) => {
  const { state, open } = await setup(page, { count: 1 });
  state.delays[ids[0]] = 1000;
  state.byOrder[ids[1]] = [];
  await open();
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await open(3002);
  await expect(
    page.getByText('Sin choferes disponibles', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(confirm(page)).toBeDisabled();
  await expect.poll(() => state.candidateRequests.length).toBe(2);
  await page.waitForTimeout(1100);
  await expect(page.getByRole('radio')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toContainText('Solicitud SOL-3002');
  expect(state.calls).toHaveLength(0);
});

test('GPS y agenda ausentes no se presentan como cero, ubicación predeterminada ni restricción nueva', async ({
  page,
}) => {
  const { state, open } = await setup(page, { count: 1, noLocation: true });
  state.candidates = state.candidates.map((c) => ({
    ...c,
    etaSeconds: null,
    distanceMeters: null,
    detourMeters: null,
    maxOrders: undefined,
    routeFit: 'GPS_PENDING',
  }));
  await open();
  await expect(
    page.getByText(/Ubicación de recogida no disponible/),
  ).toBeVisible();
  await expect(
    page
      .locator('.leaflet-marker-pane')
      .getByRole('button', { name: 'Recogida', exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('dialog').getByText('Sin horario informado'),
  ).toBeVisible();
  await expect(page.getByText('Sin estimación', { exact: true })).toHaveCount(
    2,
  );
  await page.getByRole('radio').check();
  await expect(confirm(page)).toBeEnabled();
  await expect(
    page.getByText(/El chofer no tiene una ubicación GPS reciente/),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Ver ruta completa' }),
  ).toHaveCount(0);
});

test('sin ruta se conservan marcadores y confirmación; abrir y cerrar no duplica mapas', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const { open } = await setup(page, { count: 1 });
  await page.route('https://api.mapbox.com/directions/**', (route) =>
    route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'application/json',
      body: '{"code":"NoRoute","routes":[]}',
    }),
  );
  for (let i = 0; i < 3; i++) {
    await open();
    await page.getByRole('radio').check();
    await expect(
      page.getByRole('status').filter({ hasText: 'Recorrido no disponible.' }),
    ).toBeVisible();
    await expect(confirm(page)).toBeEnabled();
    await expect(page.locator('.leaflet-container')).toHaveCount(1);
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await expect(page.locator('.leaflet-container')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('cola vacía y error de carga tienen estados distintos y reintento', async ({
  page,
}) => {
  const { state } = await setup(page, { empty: true });
  await expect(
    page.getByText('Sin recogidas pendientes', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  state.listFailure = true;
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'No se pudo cargar la cola de despacho',
  );
  await expect(
    page.getByText('Sin recogidas pendientes', { exact: true }),
  ).toHaveCount(0);
  state.listFailure = false;
  state.queue = [ids[0]];
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(
    page.getByRole('button', { name: /Asignar chofer a SOL-3001/ }),
  ).toBeEnabled();
});

test('responsive: mapa y candidatos junto al footer en escritorio, modal usable en tablet y móvil', async ({
  page,
}) => {
  const { open } = await setup(page);
  await page.screenshot({
    path: 'artifacts/dispatch/inbox.png',
    fullPage: true,
  });
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1024, 768],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    await open();
    await page.getByRole('radio').first().check();
    await expect(confirm(page)).toBeEnabled();
    const button = await confirm(page).boundingBox(),
      dialog = await page.getByRole('dialog').boundingBox();
    expect(button.y).toBeGreaterThanOrEqual(dialog.y);
    expect(button.y + button.height).toBeLessThanOrEqual(height);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    expect(
      await page
        .getByRole('dialog')
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    if (width >= 768) {
      const panels = await page
        .locator('.dispatch-assignment-content > section')
        .evaluateAll((nodes) =>
          nodes.map((n) => ({
            x: n.getBoundingClientRect().x,
            y: n.getBoundingClientRect().y,
          })),
        );
      expect(Math.abs(panels[0].y - panels[1].y)).toBeLessThan(2);
      expect(panels[1].x).toBeGreaterThan(panels[0].x);
    }
    if (width === 1440 || width === 1366 || width === 390) {
      await page.getByRole('button', { name: 'Ver ruta completa' }).click();
      await expect(confirm(page)).toBeEnabled();
      await page.screenshot({ path: `artifacts/dispatch/modal-${width}.png` });
    }
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Usar menú compacto' }).click();
  await open();
  await expect(confirm(page)).toBeVisible();
  await expect(page.locator('.leaflet-container')).toHaveCount(1);
});
