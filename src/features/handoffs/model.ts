import type { BackendOrderSummary } from '../../services/api/ordersApi';

export type QueueKey =
  'HEADING_TO_FACILITY' | 'DELIVERY_ASSIGNED' | 'READY_FOR_PICKUP';
export type MovementRow = BackendOrderSummary & {
  customer?: { user?: { name?: string | null } | null } | null;
};
export const QUEUES = [
  {
    status: 'HEADING_TO_FACILITY',
    type: 'DRIVER_TO_FACILITY',
    title: 'Llegan a planta',
    hint: 'Recepción de prendas entregadas por el chofer.',
    action: 'Validar recepción',
    empty: 'Sin recepciones pendientes',
    emptyHint: 'No hay prendas pendientes de recepción en planta.',
  },
  {
    status: 'DELIVERY_ASSIGNED',
    type: 'FACILITY_TO_DRIVER',
    title: 'Salen a reparto',
    hint: 'Entrega de prendas desde la sede al chofer.',
    action: 'Validar salida',
    empty: 'Sin salidas pendientes',
    emptyHint: 'No hay solicitudes pendientes de entrega al chofer.',
  },
  {
    status: 'READY_FOR_PICKUP',
    type: 'FACILITY_TO_CUSTOMER',
    title: 'Retiro en sede',
    hint: 'Retiro de prendas por el cliente o un autorizado.',
    action: 'Validar retiro',
    empty: 'Sin retiros pendientes',
    emptyHint: 'No hay solicitudes pendientes de retiro en sede.',
  },
] as const;
export type MovementQueue = (typeof QUEUES)[number];
export const QR = /^LDH1:([^:]+):([A-Z_]+):(.{16,128})$/;
export type ScanResult =
  | { kind: 'qr'; orderId: string; raw: string }
  | { kind: 'code'; code: string }
  | { kind: 'error'; message: string };
/** Identificación local del formato; las comprobaciones y transiciones siguen en el detalle. */
export function interpretScan(raw: string): ScanResult {
  const value = raw.trim();
  if (!value)
    return {
      kind: 'error',
      message: 'Escanea el QR o escribe el código de 6 dígitos.',
    };
  if (/^\d{6}$/.test(value)) return { kind: 'code', code: value };
  const qr = value.match(QR);
  if (qr) {
    if (!QUEUES.some((q) => q.type === qr[2]))
      return {
        kind: 'error',
        message:
          'Este QR no es de un traspaso en la sede: lo valida el chofer en su app.',
      };
    return { kind: 'qr', orderId: qr[1], raw: value };
  }
  return {
    kind: 'error',
    message:
      'No es un código válido. Usa el QR o el código de 6 dígitos que muestra quien entrega.',
  };
}
export const solLabel = (row: MovementRow) =>
  `SOL-${String(row.number).padStart(4, '0')}`;
export const movementRows = (rows: MovementRow[], facilityId: string) =>
  rows.filter((row) => !facilityId || row.facilityId === facilityId);
export function searchMovements(rows: MovementRow[], input: string) {
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es');
  const term = normalize(input.trim());
  return rows.filter((row) =>
    normalize(
      `${solLabel(row)} ${row.id} ${row.customer?.user?.name ?? ''}`,
    ).includes(term),
  );
}
