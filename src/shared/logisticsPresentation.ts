export function formatArrival(seconds: number | null | undefined) {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0)
    return 'Sin estimación';
  const minutes = Math.ceil(seconds / 60);
  return minutes >= 60
    ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`
    : `${minutes} min`;
}
export function formatDistance(meters: number | null | undefined) {
  return meters == null || !Number.isFinite(meters) || meters < 0
    ? 'Sin estimación'
    : `${(meters / 1000).toLocaleString('es-EC', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
}
