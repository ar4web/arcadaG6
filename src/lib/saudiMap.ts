// Self-drawn map of Saudi Arabia (no tiles, no outside requests: the content policy blocks them).
// The outline is a rough, hand-made approximation for orientation only; it is not a survey border.
// Projection: equirectangular, scaled by cos(latitude) so shapes look right.
export const MAP_BOUNDS = { minLat: 16, maxLat: 33, minLng: 34, maxLng: 56 } as const;
const COS = Math.cos((24.5 * Math.PI) / 180);
export const MAP_WIDTH = 600;
export const MAP_HEIGHT = Math.round(MAP_WIDTH * ((MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat) / ((MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng) * COS)));

export function toXY(lat: number, lng: number): { x: number; y: number } {
  const x = ((lng - MAP_BOUNDS.minLng) / (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng)) * MAP_WIDTH;
  const y = ((MAP_BOUNDS.maxLat - lat) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * MAP_HEIGHT;
  return { x, y };
}

export function fromXY(x: number, y: number): { lat: number; lng: number } {
  const lng = MAP_BOUNDS.minLng + (x / MAP_WIDTH) * (MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng);
  const lat = MAP_BOUNDS.maxLat - (y / MAP_HEIGHT) * (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat);
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

// Clockwise outline (lat, lng): Gulf of Aqaba, Jordan and Iraq borders, Gulf coast, Qatar and UAE,
// Oman and Yemen borders, Red Sea coast.
export const SAUDI_OUTLINE: [number, number][] = [
  [29.5, 34.9], [32.15, 38.9], [32.0, 39.3], [31.4, 39.3], [30.5, 40.4], [29.9, 41.5], [29.2, 43.6],
  [29.3, 44.6], [29.1, 46.0], [29.2, 46.6], [28.7, 48.0], [28.1, 48.7], [27.5, 49.3], [26.7, 50.2],
  [26.0, 50.6], [25.0, 50.7], [24.5, 51.6], [24.1, 51.6], [22.6, 55.2], [22.0, 55.5], [20.0, 55.6],
  [19.0, 52.0], [18.0, 52.5], [17.3, 54.0], [16.9, 52.2], [16.4, 44.0], [16.9, 42.6], [17.5, 41.2],
  [18.5, 40.5], [20.0, 40.0], [21.5, 39.1], [22.5, 38.0], [24.1, 38.1], [26.0, 36.5], [27.5, 35.0],
  [28.5, 34.7],
];

export function outlinePath(): string {
  return SAUDI_OUTLINE.map(([lat, lng], i) => {
    const { x, y } = toXY(lat, lng);
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ') + ' Z';
}

export function pointInMapBounds(lat: number, lng: number): boolean {
  return lat >= MAP_BOUNDS.minLat && lat <= MAP_BOUNDS.maxLat && lng >= MAP_BOUNDS.minLng && lng <= MAP_BOUNDS.maxLng;
}
