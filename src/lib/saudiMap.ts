// Map of Saudi Arabia, drawn as SVG from real coastline data (src/lib/saudiGeoData.ts).
// Equirectangular projection, corrected by cos(latitude) so shapes keep their proportions.
// Saudi Arabia is centred in a wide frame; neighbouring countries fill the sides for context.
import { GEO_RINGS } from './saudiGeoData.ts';

// Area where a site may be placed by a click. Sites must still be inside Saudi Arabia (checked separately).
export const MAP_BOUNDS = { minLat: 16, maxLat: 33, minLng: 34, maxLng: 56 } as const;
export const MAP_WIDTH = 1000;
export const MAP_HEIGHT = 520;

const CENTER_LAT = (MAP_BOUNDS.minLat + MAP_BOUNDS.maxLat) / 2;
const CENTER_LNG = (MAP_BOUNDS.minLng + MAP_BOUNDS.maxLng) / 2;
const COS = Math.cos((CENTER_LAT * Math.PI) / 180);
// Pixels per degree of latitude. The frame height limits the scale, so the whole Kingdom fits.
export const MAP_SCALE = Math.min(MAP_HEIGHT / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat), MAP_WIDTH / ((MAP_BOUNDS.maxLng - MAP_BOUNDS.minLng) * COS));
// Kilometres per degree of latitude, used to draw a site's check-in radius on the map.
const KM_PER_DEG = 111.32;

export function toXY(lat: number, lng: number): { x: number; y: number } {
  return {
    x: MAP_WIDTH / 2 + (lng - CENTER_LNG) * COS * MAP_SCALE,
    y: MAP_HEIGHT / 2 - (lat - CENTER_LAT) * MAP_SCALE,
  };
}

export function fromXY(x: number, y: number): { lat: number; lng: number } {
  const lat = CENTER_LAT - (y - MAP_HEIGHT / 2) / MAP_SCALE;
  const lng = CENTER_LNG + (x - MAP_WIDTH / 2) / (COS * MAP_SCALE);
  return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}

// Radius in map pixels for a check-in radius in metres.
export function radiusPx(radiusM: number): number {
  return (radiusM / 1000 / KM_PER_DEG) * MAP_SCALE;
}

function ringPath(ring: [number, number][]): string {
  return ring.map(([lat, lng], i) => {
    const { x, y } = toXY(lat, lng);
    return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ') + ' Z';
}

// SVG path data for one country (all of its polygons and rings).
export function countryPath(code: string): string {
  return (GEO_RINGS[code] ?? []).flatMap(polygon => polygon.map(ringPath)).join(' ');
}

export const NEIGHBOUR_CODES = Object.keys(GEO_RINGS).filter(code => code !== 'SA');

export function pointInMapBounds(lat: number, lng: number): boolean {
  return lat >= MAP_BOUNDS.minLat && lat <= MAP_BOUNDS.maxLat && lng >= MAP_BOUNDS.minLng && lng <= MAP_BOUNDS.maxLng;
}
