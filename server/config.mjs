// Runtime settings from environment variables. Secrets stay on the server and are never sent to the browser.
// Copy .env.example to .env and fill in only what you have. Anything left empty falls back to manual entry.

/** Origin of the map tile URL MAP_TILE_URL (https only). Returns null when unset or invalid. */
export function tileOrigin(url) {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.origin : null;
  } catch {
    return null;
  }
}

/**
 * Content Security Policy. Scripts and styles stay 'self' only (no inline styles or scripts).
 * The map tile host is added to img-src only when MAP_TILE_URL is set.
 */
export function buildCsp(env = process.env) {
  const tiles = tileOrigin(env.MAP_TILE_URL);
  const img = ["'self'", 'data:', ...(tiles ? [tiles] : [])].join(' ');
  return [
    "default-src 'self'",
    `img-src ${img}`,
    "font-src 'self' data:",
    "style-src 'self'",
    "connect-src 'self'",
    "script-src 'self'",
  ].join('; ');
}

/** ZATCA e-invoicing gate: off (default), sandbox, or production. Live steps need credentials. */
export function zatcaMode(env = process.env) {
  const mode = String(env.ARCADA_ZATCA_MODE || 'off').toLowerCase();
  return ['off', 'sandbox', 'production'].includes(mode) ? mode : 'off';
}

/**
 * What the browser may know about optional services (no secrets). Each flag is true only when the
 * feature is actually built and configured; until then the app shows manual entry.
 */
export function publicConfig(env = process.env) {
  return {
    mapTiles: false,            // true only once the tile renderer exists; the vector outline is the fallback
    mapAttribution: tileOrigin(env.MAP_TILE_URL) ? (env.MAP_TILE_ATTRIBUTION || 'Map data © OpenStreetMap contributors') : null,
    addressLookup: String(env.NATIONAL_ADDRESS_API_KEY ?? '').trim() === 'mock' ? 'sample' : 'manual',
    zatca: zatcaMode(env),      // 'off' until credentials are added
  };
}
