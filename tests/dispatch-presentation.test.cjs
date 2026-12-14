require('./ts-loader.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const values = new Map();
global.localStorage = {
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => values.set(key, value),
  removeItem: (key) => values.delete(key),
};
const {
  formatArrival,
  formatDistance,
} = require('../src/shared/logisticsPresentation.ts');
const { pickupSchedule } = require('../src/features/dispatch/presentation.ts');
const { mapBackendOrderToOrder } = require('../src/services/api/ordersApi.ts');
const {
  mapBackendDriverToDriver,
} = require('../src/services/api/driversApi.ts');
const raw = {
  id: 'test-order',
  number: 1,
  status: 'CONFIRMED',
  mode: 'HOME_HOME',
  facilityId: 'f',
  paymentStatus: 'PAID',
  pricingStatus: 'ESTIMATED',
  total: '15',
  version: 3,
  createdAt: '2026-12-14T12:00:00Z',
  legs: [],
  items: [],
  events: [],
};

test('las estimaciones preservan unidades, cero y datos ausentes sin valores inválidos', () => {
  assert.equal(formatArrival(406 * 60), '6 h 46 min');
  assert.equal(formatArrival(3600), '1 h');
  assert.equal(formatArrival(0), '0 min');
  assert.equal(formatDistance(419400), '419,4 km');
  assert.equal(formatDistance(0), '0,0 km');
  for (const value of [undefined, null, NaN, Infinity, -1]) {
    assert.equal(formatArrival(value), 'Sin estimación');
    assert.equal(formatDistance(value), 'Sin estimación');
  }
});
test('la presentación no convierte los respaldos operativos de agenda y ubicación en datos confirmados', () => {
  const order = mapBackendOrderToOrder(raw);
  assert.equal(order.pickupSource.coordinates, undefined);
  assert.equal(order.pickupSource.date, undefined);
  assert.equal(order.pickupSource.timeSlot, undefined);
  assert.equal(pickupSchedule(order), 'Sin horario informado');
  assert.ok(order.customerAddress.coordinates); // El modelo operativo previo sigue intacto.
  assert.equal(order.version, 3);
});
test('los datos de recogida informados se conservan con fecha de calendario y coordenada cero válida', () => {
  const order = mapBackendOrderToOrder({
    ...raw,
    legs: [
      {
        id: 'leg',
        kind: 'INBOUND',
        latitude: 0,
        longitude: -79.9,
        addressText: 'Dirección de prueba',
        slot: { date: '2026-12-14', startTime: '12:00', endTime: '14:00' },
      },
    ],
  });
  assert.deepEqual(order.pickupSource.coordinates, { lat: 0, lng: -79.9 });
  assert.equal(order.pickupSource.address, 'Dirección de prueba');
  assert.match(pickupSchedule(order), /14 dic 2026 · 12:00–14:00/);
});
test('las coordenadas reportadas se distinguen del respaldo geográfico sin alterar disponibilidad', () => {
  const driver = {
    id: 'd',
    name: 'Chofer de prueba',
    email: 'driver@example.test',
    facilityId: 'f',
    status: 'AVAILABLE',
    latitude: -2.1,
    longitude: -79.9,
    locationAt: '2026-12-14T12:00:00Z',
    activeLegsCount: 2,
  };
  const mapped = mapBackendDriverToDriver(driver);
  assert.equal(mapped.location.reported, true);
  assert.equal(mapped.status, 'AVAILABLE');
  const missing = mapBackendDriverToDriver({
    ...driver,
    latitude: null,
    longitude: null,
  });
  assert.equal(missing.location.reported, false);
  assert.equal(missing.status, 'AVAILABLE');
});
