require('./ts-loader.cjs');
const values = new Map();
global.localStorage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: (key) => values.delete(key),
};
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  deliverySummary,
  matchesView,
  slotHasElapsed,
  displayDeliveryDate,
  canOpenAssignment,
  requiresDeliveryReschedule,
  filterDeliveryRows,
} = require('../src/features/deliveries/presentation.ts');
const row = (status = 'READY_FOR_DELIVERY', extra = {}) => ({
  id: 'r',
  trackingNumber: 'SOL-0012',
  customerName: 'María Prueba',
  addressText: 'Dirección de prueba',
  status,
  driverId: null,
  slotId: 'slot',
  scheduledDate: '2026-12-16',
  slotEndTime: '18:00',
  scheduling: {
    timezone: 'America/Guayaquil',
    requiresReschedule: false,
    expiredLegs: [],
  },
  ...extra,
});

test('las cuatro métricas conservan su definición sobre el conjunto cargado', () => {
  const rows = [
    row(),
    row('DELIVERY_ASSIGNED', { scheduledDate: '2026-12-15' }),
    row('OUT_FOR_DELIVERY', { scheduledDate: null }),
    row('ARRIVED_FOR_DELIVERY', { scheduledDate: '2026-12-15' }),
    row('DELIVERED'),
  ];
  assert.deepEqual(deliverySummary(rows, new Date(2026, 11, 16, 12)), {
    today: 2,
    route: 2,
    delivered: 1,
    queue: 5,
  });
});
test('las vistas no confunden chofer histórico con asignación activa', () => {
  assert.equal(
    matchesView(row('DELIVERED', { driverId: 'driver' }), 'assigned'),
    false,
  );
  assert.equal(
    matchesView(row('DELIVERED', { driverId: 'driver' }), 'delivered'),
    true,
  );
  assert.equal(
    matchesView(row('DELIVERY_ASSIGNED', { driverId: 'driver' }), 'assigned'),
    true,
  );
  assert.equal(matchesView(row('ARRIVED_FOR_DELIVERY'), 'route'), true);
  assert.equal(matchesView(row(), 'unassigned'), true);
});
test('la franja transcurrida respeta fecha civil, fin y zona sin alterar la posibilidad de asignar', () => {
  assert.equal(
    slotHasElapsed(row(), '', Date.parse('2026-12-16T22:59:59Z')),
    false,
  );
  assert.equal(
    slotHasElapsed(row(), '', Date.parse('2026-12-16T23:00:00Z')),
    true,
  );
  assert.equal(
    slotHasElapsed(row(), '', Date.parse('2026-12-17T03:00:00Z')),
    true,
  );
  assert.equal(canOpenAssignment(row()), true);
  assert.equal(
    slotHasElapsed(row('DELIVERED'), '', Date.parse('2026-12-17T03:00:00Z')),
    false,
  );
  for (const extra of [
    { scheduledDate: null },
    { scheduledDate: '2026-02-30' },
    { slotEndTime: null },
    { slotEndTime: '80:00' },
    { scheduling: undefined },
    { scheduling: { timezone: 'invalid' } },
  ])
    assert.equal(
      slotHasElapsed(
        row('READY_FOR_DELIVERY', extra),
        '',
        Date.parse('2026-12-17T03:00:00Z'),
      ),
      false,
    );
});
test('solo el dato oficial activa la reprogramación requerida y no se ofrece reasignación', () => {
  const expired = row('READY_FOR_DELIVERY', {
    scheduling: {
      timezone: 'America/Guayaquil',
      requiresReschedule: true,
      expiredLegs: ['OUTBOUND'],
    },
  });
  assert.equal(requiresDeliveryReschedule(expired), true);
  assert.equal(canOpenAssignment(expired), false);
  assert.equal(
    canOpenAssignment(row('READY_FOR_DELIVERY', { driverId: 'existing' })),
    false,
  );
  assert.equal(
    canOpenAssignment(row('READY_FOR_DELIVERY', { slotId: null })),
    false,
  );
});
test('fecha y búsqueda preservan los datos disponibles y el alcance de los filtros', () => {
  assert.equal(displayDeliveryDate('2026-12-15T00:00:00Z'), '15 dic 2026');
  assert.equal(displayDeliveryDate(null), 'Sin fecha');
  assert.equal(displayDeliveryDate('2026-02-30'), 'Sin fecha');
  const rows = [
    row(),
    row('DELIVERED', { id: 'b', customerName: 'Otro', driverId: 'd' }),
  ];
  assert.equal(
    filterDeliveryRows(rows, 'all', 'ALL', 'ALL', 'maria').length,
    1,
  );
  assert.equal(
    filterDeliveryRows(rows, 'all', 'ALL', 'UNASSIGNED', '').length,
    1,
  );
  assert.equal(filterDeliveryRows(rows, 'all', 'DELIVERED', 'd', '').length, 1);
  assert.equal(rows.length, 2);
});
