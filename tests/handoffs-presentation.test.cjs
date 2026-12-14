require('./ts-loader.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  QUEUES,
  interpretScan,
  movementRows,
  searchMovements,
} = require('../src/features/handoffs/model.ts');

test('las categorías conservan exactamente los estados y traspasos actuales', () => {
  assert.deepEqual(
    QUEUES.map((q) => [q.status, q.type]),
    [
      ['HEADING_TO_FACILITY', 'DRIVER_TO_FACILITY'],
      ['DELIVERY_ASSIGNED', 'FACILITY_TO_DRIVER'],
      ['READY_FOR_PICKUP', 'FACILITY_TO_CUSTOMER'],
    ],
  );
});
test('la identificación conserva ceros iniciales y el contenido íntegro de los QR autorizados', () => {
  assert.deepEqual(interpretScan(' 000042 '), { kind: 'code', code: '000042' });
  for (const q of QUEUES) {
    const raw = `LDH1:order-test:${q.type}:${'A'.repeat(128)}`;
    assert.deepEqual(interpretScan(raw), {
      kind: 'qr',
      orderId: 'order-test',
      raw,
    });
  }
  assert.equal(
    interpretScan('LDH1:test:CUSTOMER_TO_DRIVER:0123456789abcdef').kind,
    'error',
  );
  for (const raw of [
    '',
    'abc',
    '12345',
    '1234567',
    'LDH1:test:DRIVER_TO_FACILITY:short',
  ])
    assert.equal(interpretScan(raw).kind, 'error');
});
test('la búsqueda opera sobre la sede seleccionada y no cambia la clasificación ni los contadores', () => {
  const rows = [
    {
      id: 'a',
      number: 12,
      facilityId: 'f1',
      customer: { user: { name: 'María de prueba' } },
    },
    { id: 'b', number: 13, facilityId: 'f2', customer: null },
  ];
  const scoped = movementRows(rows, 'f1');
  assert.equal(scoped.length, 1);
  assert.deepEqual(searchMovements(scoped, 'maria'), [rows[0]]);
  assert.deepEqual(searchMovements(scoped, 'SOL-0012'), [rows[0]]);
  assert.deepEqual(searchMovements(scoped, 'SOL-0013'), []);
  assert.equal(rows.length, 2);
});
