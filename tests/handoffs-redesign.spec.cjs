const { test, expect } = require('./support/fixtures.cjs');
const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
};
const TOKEN = 'test-camera-token-0123456789abcdef';
const ORDER = '11111111-1111-4111-8111-111111111111';
const statuses = [
  'HEADING_TO_FACILITY',
  'DELIVERY_ASSIGNED',
  'READY_FOR_PICKUP',
];
async function setup(page, options = {}) {
  const record = (id, number, status, name, facilityId = 'f1') => ({
    id,
    number,
    status,
    mode: status === 'READY_FOR_PICKUP' ? 'HOME_STORE' : 'HOME_HOME',
    facilityId,
    paymentStatus: 'PAID',
    pricingStatus: 'ESTIMATED',
    total: '12',
    version: 6,
    createdAt: '2026-12-14T12:00:00Z',
    customer: { user: { name } },
  });
  const state = {
    queues: {
      HEADING_TO_FACILITY: [
        record(ORDER, 1001, statuses[0], 'María Prueba'),
        record('arrival-2', 1004, statuses[0], 'Cliente Sur', 'f2'),
      ],
      DELIVERY_ASSIGNED: [
        record('delivery-1', 1002, statuses[1], 'Luis Prueba'),
      ],
      READY_FOR_PICKUP: [
        record('pickup-1', 1003, statuses[2], 'Cliente Retiro'),
      ],
    },
    listCalls: 0,
    detailCalls: 0,
    mutations: [],
    fail: false,
    delay: 0,
    partial: false,
  };
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route(
    /\/api\/v1\/(orders|facilities)(\/[^?]*)?(\?.*)?$/,
    async (route) => {
      const request = route.request(),
        url = new URL(request.url()),
        path = url.pathname.replace(/^.*\/api\/v1/, '');
      if (request.method() === 'OPTIONS')
        return route.fulfill({ status: 204, headers: cors });
      const json = (body, status = 200) =>
        route.fulfill({
          status,
          headers: cors,
          contentType: 'application/json',
          body: JSON.stringify(body),
        });
      if (request.method() !== 'GET') {
        state.mutations.push(path);
        return json({ message: 'La bandeja no debe mutar custodia' }, 400);
      }
      if (path === '/facilities')
        return json([
          { id: 'f1', name: 'Sede Norte', address: 'Dirección de prueba' },
          { id: 'f2', name: 'Sede Sur', address: 'Dirección de prueba' },
        ]);
      if (path === '/orders') {
        state.listCalls++;
        const data = state.queues[url.searchParams.get('status')] ?? [],
          failure = state.fail;
        if (state.delay)
          await new Promise((resolve) => setTimeout(resolve, state.delay));
        return failure
          ? json({ message: 'Servidor de prueba no disponible' }, 503)
          : json({
              page: 1,
              pageSize: 100,
              total: state.partial ? data.length + 100 : data.length,
              data,
            });
      }
      if (path.endsWith('/handoffs')) return json([]);
      if (/^\/orders\/[^/]+$/.test(path)) {
        state.detailCalls++;
        const id = path.split('/').pop();
        const found = Object.values(state.queues)
          .flat()
          .find((row) => row.id === id);
        return found
          ? json({ ...found, items: [], legs: [], events: [] })
          : json({ message: 'Solicitud no disponible' }, 404);
      }
      return json([]);
    },
  );
  if (options.empty) for (const key of statuses) state.queues[key] = [];
  await page.goto('/operations/handoffs', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('tab', { name: /Llegan a planta/ })).toHaveText(
    `Llegan a planta (${state.queues.HEADING_TO_FACILITY.length})`,
    { timeout: 15000 },
  );
  await expect(
    page.getByRole('button', { name: 'Actualizar', exact: true }),
  ).toBeEnabled();
  return state;
}
async function mockCamera(
  page,
  {
    denied = false,
    deferred = false,
    decoderDeferred = false,
    missing = false,
  } = {},
) {
  await page.addInitScript(
    (options) => {
      window.__camera = {
        requests: 0,
        readers: 0,
        stops: 0,
        tracks: [],
        resolvers: [],
        decoders: [],
        callbacks: [],
      };
      const state = window.__camera;
      const makeStream = () => {
        const track = {
          readyState: 'live',
          stop() {
            this.readyState = 'ended';
          },
        };
        state.tracks.push(track);
        return { getTracks: () => [track] };
      };
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: options.missing
          ? undefined
          : {
              getUserMedia: async () => {
                state.requests++;
                if (options.denied)
                  throw new DOMException('Denied in test', 'NotAllowedError');
                if (options.deferred)
                  return new Promise((resolve) =>
                    state.resolvers.push(() => resolve(makeStream())),
                  );
                return makeStream();
              },
            },
      });
      state.decoderDeferred = options.decoderDeferred;
    },
    { denied, deferred, decoderDeferred, missing },
  );
  await page.route(/(?:@|%40)zxing_browser\.js(?:\?.*)?$/, (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
    export class BrowserQRCodeReader {
      constructor() { window.__camera.readers++; }
      async decodeFromStream(stream, video, callback) {
        const s = window.__camera;
        const emit = text => callback({ getText: () => text });
        s.callbacks.push(emit); s.emit = emit;
        const controls = { stop() { s.stops++; } };
        if (s.decoderDeferred) return new Promise(resolve => s.decoders.push(() => resolve(controls)));
        return controls;
      }
    }`,
    }),
  );
}
async function openCamera(page) {
  await page
    .getByRole('button', { name: 'Escanear con cámara', exact: true })
    .click();
  await expect(
    page.getByRole('dialog', { name: 'Escanear código QR' }),
  ).toBeVisible();
}
const liveTracks = (page) =>
  page.evaluate(
    () =>
      window.__camera.tracks.filter((track) => track.readyState === 'live')
        .length,
  );

test.use({ viewport: { width: 1440, height: 900 } });

test('pestañas y filtros usan datos autorizados cargados, conservan contexto y no repiten consultas', async ({
  page,
}) => {
  const state = await setup(page);
  const calls = state.listCalls;
  await page.getByRole('tab', { name: /Llegan a planta/ }).press('ArrowRight');
  await expect(
    page.getByRole('tab', { name: /Salen a reparto/ }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel')).toContainText('SOL-1002');
  await page.getByLabel('Sede', { exact: true }).selectOption('f1');
  await expect(
    page.getByRole('tab', { name: /Llegan a planta/ }),
  ).toContainText('(1)');
  await page
    .getByRole('searchbox', { name: 'Buscar solicitud o cliente' })
    .fill('Luis');
  await expect(page.getByRole('tabpanel')).toContainText('Luis Prueba');
  await page.getByRole('searchbox').fill('sin coincidencias');
  await expect(page.getByText('No se encontraron solicitudes.', { exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Salen a reparto/ })).toContainText('(1)');
  await page.getByRole('searchbox').fill('Luis');
  expect(state.listCalls).toBe(calls);
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Actualizar', exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole('tab', { name: /Salen a reparto/ }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('searchbox')).toHaveValue('Luis');
  await expect(page).toHaveURL(/\/operations\/handoffs$/);
  await page.getByRole('button', { name: 'Validar salida SOL-1002' }).click();
  await expect(page).toHaveURL(/\/operations\/orders\/delivery-1$/);
  await page.goBack();
  await expect(
    page.getByRole('tab', { name: /Salen a reparto/ }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Sede', { exact: true })).toHaveValue('f1');
  await expect(page.getByRole('searchbox')).toHaveValue('Luis');
  expect(state.mutations).toEqual([]);
});

test('búsqueda sin resultados, categorías vacías y datos parciales se distinguen del error', async ({
  page,
}) => {
  const state = await setup(page, { empty: true });
  await expect(
    page.getByText('Sin recepciones pendientes', { exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: 'artifacts/handoffs/empty.png', fullPage: true });
  for (const [tab, empty] of [
    ['Salen a reparto', 'Sin salidas pendientes'],
    ['Retiro en sede', 'Sin retiros pendientes'],
  ]) {
    await page.getByRole('tab', { name: new RegExp(tab) }).click();
    await expect(page.getByText(empty, { exact: true })).toBeVisible();
  }
  state.fail = true;
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'No se pudieron consultar los movimientos',
  );
  await expect(page.getByText(/última consulta/).first()).toBeVisible();
  await page.screenshot({
    path: 'artifacts/handoffs/error.png',
    fullPage: true,
  });
  state.fail = false;
  state.partial = true;
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(
    page.getByText(/Se muestran hasta 100 movimientos por etapa/),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('confirmación manual permanece en la página y se invalida si el movimiento desaparece', async ({
  page,
}) => {
  const state = await setup(page);
  const input = page.getByRole('textbox', { name: 'QR o código de 6 dígitos' });
  await input.fill('000042');
  await input.press('Enter');
  await page
    .getByRole('button', { name: 'Validar recepción SOL-1001' })
    .click();
  await expect(
    page.getByRole('group', { name: 'Confirmar la solicitud' }),
  ).toContainText('000042');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  state.queues.HEADING_TO_FACILITY = [];
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Esta solicitud ya no se encuentra disponible',
  );
  await expect(
    page.getByRole('button', { name: 'Validar en SOL-1001' }),
  ).toBeDisabled();
  expect(state.mutations).toEqual([]);
});

test('cámara solo al abrir, Escape y alternativa manual liberan recursos y restauran foco', async ({
  page,
}) => {
  await mockCamera(page);
  await setup(page);
  expect(await page.evaluate(() => window.__camera.requests)).toBe(0);
  for (let i = 0; i < 3; i++) {
    await openCamera(page);
    await expect(
      page
        .getByRole('status')
        .filter({ hasText: 'Esperando lectura del código' }),
    ).toBeVisible();
    await expect.poll(() => liveTracks(page)).toBe(1);
    if (i === 0)
      await page.screenshot({ path: 'artifacts/handoffs/camera.png' });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(() => liveTracks(page)).toBe(0);
    await expect(
      page.getByRole('button', { name: 'Escanear con cámara' }),
    ).toBeFocused();
  }
  await openCamera(page);
  await page
    .getByRole('button', { name: 'Ingresar código manualmente', exact: true })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'QR o código de 6 dígitos' }),
  ).toBeFocused();
  await expect.poll(() => liveTracks(page)).toBe(0);
  expect(
    await page.evaluate(() => window.__camera.readers),
  ).toBeLessThanOrEqual(4);
});

test('permiso denegado y cámara no disponible ofrecen recuperación sin validar custodia', async ({
  page,
}) => {
  await mockCamera(page, { denied: true });
  const state = await setup(page);
  await openCamera(page);
  await expect(page.getByRole('alert')).toContainText(
    'No se dispone de acceso a la cámara',
  );
  await page.screenshot({ path: 'artifacts/handoffs/camera-denied.png' });
  await page.getByRole('button', { name: 'Reintentar cámara' }).click();
  await expect
    .poll(() => page.evaluate(() => window.__camera.requests))
    .toBe(2);
  await page
    .getByRole('button', { name: 'Ingresar código manualmente' })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'QR o código de 6 dígitos' }),
  ).toBeFocused();
  expect(state.mutations).toEqual([]);
});

test('permiso que llega después de cerrar no deja cámara ni lector en segundo plano', async ({
  page,
}) => {
  await mockCamera(page, { deferred: true });
  await setup(page);
  await openCamera(page);
  await expect
    .poll(() => page.evaluate(() => window.__camera.requests))
    .toBe(1);
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.evaluate(() => window.__camera.resolvers[0]());
  await expect
    .poll(() => page.evaluate(() => window.__camera.tracks.length))
    .toBe(1);
  await expect.poll(() => liveTracks(page)).toBe(0);
  expect(await page.evaluate(() => window.__camera.readers)).toBe(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('lector que termina de iniciar después del cierre se detiene e ignora resultados antiguos', async ({
  page,
}) => {
  await mockCamera(page, { decoderDeferred: true });
  const state = await setup(page);
  await openCamera(page);
  await expect
    .poll(() => page.evaluate(() => window.__camera.decoders.length))
    .toBe(1);
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    window.__camera.decoders[0]();
    window.__camera.callbacks[0]('000042');
  });
  await expect.poll(() => liveTracks(page)).toBe(0);
  await expect
    .poll(() => page.evaluate(() => window.__camera.stops))
    .toBeGreaterThan(0);
  await expect(page.getByText(/Código 000042 listo/)).toHaveCount(0);
  expect(state.detailCalls).toBe(0);
});

test('QR repetido en varios frames abre una sola solicitud y detiene la cámara', async ({
  page,
}) => {
  await mockCamera(page);
  const state = await setup(page);
  await openCamera(page);
  await expect
    .poll(() => page.evaluate(() => window.__camera.callbacks.length))
    .toBe(1);
  await page.evaluate((qr) => {
    window.__camera.emit(qr);
    window.__camera.emit(qr);
    window.__camera.emit(qr);
  }, `LDH1:${ORDER}:DRIVER_TO_FACILITY:${TOKEN}`);
  await expect(page).toHaveURL(
    (url) => url.pathname === `/operations/orders/${ORDER}` && !url.search,
  );
  await expect(
    page
      .getByRole('region', { name: 'Recepción en planta' })
      .getByRole('textbox', { name: 'Código del chofer' }),
  ).toHaveValue(`LDH1:${ORDER}:DRIVER_TO_FACILITY:${TOKEN}`);
  await expect.poll(() => liveTracks(page)).toBe(0);
  expect(state.detailCalls).toBe(1);
  expect(state.mutations).toEqual([]);
});

test('lectura inválida permite reintento y lectura manual conserva ceros iniciales', async ({
  page,
}) => {
  await mockCamera(page);
  const state = await setup(page);
  await openCamera(page);
  await expect
    .poll(() => page.evaluate(() => window.__camera.callbacks.length))
    .toBe(1);
  await page.evaluate(() => window.__camera.emit('contenido no válido'));
  await expect(page.getByRole('alert')).toContainText('No es un código válido');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await openCamera(page);
  await expect
    .poll(() => page.evaluate(() => window.__camera.callbacks.length))
    .toBe(2);
  await page.evaluate(() => window.__camera.emit('000042'));
  await expect(
    page.getByRole('status').filter({ hasText: 'Código 000042 listo' }),
  ).toBeVisible();
  await expect.poll(() => liveTracks(page)).toBe(0);
  expect(state.detailCalls).toBe(0);
  expect(state.mutations).toEqual([]);
});

test('la bandeja responde a tiempo real sin perder pestaña, búsqueda ni sede', async ({
  page,
}) => {
  const sockets = [];
  await page.routeWebSocket(/socket\.io/, (ws) => {
    sockets.push(ws);
    ws.send(
      '0' +
        JSON.stringify({
          sid: 'handoff-eio',
          upgrades: [],
          pingInterval: 60000,
          pingTimeout: 60000,
          maxPayload: 1e6,
        }),
    );
    ws.onMessage((message) => {
      if (String(message).startsWith('40'))
        ws.send('40{"sid":"handoff-socket"}');
      if (String(message) === '2') ws.send('3');
    });
  });
  const state = await setup(page);
  await page.getByRole('tab', { name: /Retiro en sede/ }).click();
  await page.getByLabel('Sede', { exact: true }).selectOption('f1');
  await page.getByRole('searchbox').fill('Retiro');
  await expect.poll(() => sockets.length).toBeGreaterThan(0);
  const before = state.listCalls;
  state.queues.READY_FOR_PICKUP = [];
  for (const ws of sockets)
    ws.send(
      '42' +
        JSON.stringify([
          'order:status:changed',
          {
            orderId: 'pickup-1',
            status: 'DELIVERED',
            activeLeg: 'OUTBOUND',
            updatedAt: new Date().toISOString(),
          },
        ]),
    );
  await expect(
    page.getByText('Sin retiros pendientes', { exact: true }),
  ).toBeVisible();
  expect(state.listCalls).toBeGreaterThan(before);
  await expect(
    page.getByRole('tab', { name: /Retiro en sede/ }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('searchbox')).toHaveValue('Retiro');
  await expect(page.getByLabel('Sede', { exact: true })).toHaveValue('f1');
});

test('pantalla y cámara adaptables, con navegación lateral completa y mini', async ({
  page,
}) => {
  await mockCamera(page);
  await setup(page);
  for (const [width, height] of [
    [1920, 1080],
    [1440, 900],
    [1366, 768],
    [1024, 768],
    [768, 1024],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    for (const title of [
      'Llegan a planta',
      'Salen a reparto',
      'Retiro en sede',
    ]) {
      await page.getByRole('tab', { name: new RegExp(title) }).click();
      if (width === 1440)
        await page.screenshot({
          path: `artifacts/handoffs/${title === 'Llegan a planta' ? 'arrivals' : title === 'Salen a reparto' ? 'departures' : 'pickups'}.png`,
          fullPage: true,
        });
    }
    if (width === 1366 || width === 390)
      await page.screenshot({
        path: `artifacts/handoffs/inbox-${width}.png`,
        fullPage: true,
      });
    await openCamera(page);
    const dialog = await page.getByRole('dialog').boundingBox();
    expect(dialog.x).toBeGreaterThanOrEqual(0);
    expect(dialog.y + dialog.height).toBeLessThanOrEqual(height);
    await page
      .getByRole('button', { name: 'Ingresar código manualmente' })
      .click();
    await expect(
      page.getByRole('textbox', { name: 'QR o código de 6 dígitos' }),
    ).toBeFocused();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole('button', { name: 'Usar menú compacto' }).click();
  await expect(
    page.getByRole('tab', { name: /Llegan a planta/ }),
  ).toBeVisible();
});

test('sin soporte multimedia el modal ofrece entrada manual y no inicia lectores', async ({
  page,
}) => {
  await mockCamera(page, { missing: true });
  const state = await setup(page);
  await openCamera(page);
  await expect(page.getByRole('alert')).toContainText('Cámara no disponible');
  expect(await page.evaluate(() => window.__camera.requests)).toBe(0);
  expect(await page.evaluate(() => window.__camera.readers)).toBe(0);
  await page
    .getByRole('button', { name: 'Ingresar código manualmente' })
    .click();
  await expect(
    page.getByRole('textbox', { name: 'QR o código de 6 dígitos' }),
  ).toBeFocused();
  expect(state.mutations).toEqual([]);
});

test('la cámara compartida del detalle sigue cargando el QR sin confirmar la custodia', async ({
  page,
}) => {
  await mockCamera(page);
  const state = await setup(page);
  await page.getByRole('tab', { name: /Salen a reparto/ }).click();
  await page.getByRole('button', { name: 'Validar salida SOL-1002' }).click();
  const panel = page.getByRole('region', {
    name: 'Entrega al chofer para reparto',
  });
  await panel.getByRole('button', { name: 'Escanear QR', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.__camera.callbacks.length))
    .toBe(1);
  const qr = `LDH1:delivery-1:FACILITY_TO_DRIVER:${TOKEN}`;
  await page.evaluate((value) => window.__camera.emit(value), qr);
  await expect(
    panel.getByRole('textbox', { name: 'Código del chofer' }),
  ).toHaveValue(qr);
  await expect.poll(() => liveTracks(page)).toBe(0);
  expect(state.mutations).toEqual([]);
});

test('actualizar dos veces no duplica consultas y un fallo conserva filtros con aviso de datos previos', async ({
  page,
}) => {
  const state = await setup(page);
  await page.getByRole('tab', { name: /Salen a reparto/ }).click();
  await page.getByRole('searchbox').fill('Luis');
  const before = state.listCalls;
  state.delay = 300;
  await page
    .getByRole('button', { name: 'Actualizar', exact: true })
    .evaluate((button) => {
      button.click();
      button.click();
    });
  await expect(
    page.getByRole('button', { name: 'Actualizar', exact: true }),
  ).toBeEnabled();
  expect(state.listCalls - before).toBe(3);
  state.fail = true;
  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Los datos visibles corresponden a la última consulta',
  );
  await expect(page.getByRole('tabpanel')).toContainText('SOL-1002');
  await expect(
    page.getByRole('tab', { name: /Salen a reparto/ }),
  ).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('searchbox')).toHaveValue('Luis');
});
