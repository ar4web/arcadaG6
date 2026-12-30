// Saudi Arabia geography shared by the browser (src/lib/saudiPlaces.ts) and the server (server/attendance.mjs).
// Keep this the only copy: both sides import it, so a change cannot drift between check-in and the map.

// Rough national bounds of Saudi Arabia.
export const SAUDI_BOUNDS = Object.freeze({ minLat: 16, maxLat: 32.2, minLng: 34.5, maxLng: 55.7 });

// Approximate eastern limit by latitude, so the UAE, Qatar and Kuwait coasts are not accepted.
// Rough: it blocks obvious mistakes, it is not a legal border check.
export function eastLimit(lat) {
  if (lat < 22.6) return 55.7;
  if (lat < 24.1) return 51.6 + (24.1 - lat) * 2.4;
  if (lat < 27.5) return 50.3;
  if (lat < 29.3) return 48.0;
  return 46.6;
}

export function inSaudiArabia(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng)
    && lat >= SAUDI_BOUNDS.minLat && lat <= SAUDI_BOUNDS.maxLat
    && lng >= SAUDI_BOUNDS.minLng && lng <= Math.min(SAUDI_BOUNDS.maxLng, eastLimit(lat));
}
