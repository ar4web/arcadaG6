// Runtime settings from environment variables. Secrets stay on the server and are never sent to the browser.
// Copy .env.example to .env and fill in only what you have. Anything left empty falls back to manual entry.

/** Origin of a map tile URL (https only). Returns null when unset or invalid. */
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
 * The map tile host is added to img-src only when ARCADA_MAP_TILE_URL is set.
 */
export function buildCsp(env = process.env) {
  const tiles = tileOrigin(env.ARCADA_MAP_TILE_URL);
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
    mapTiles: false,            // becomes true once the tile renderer is built and ARCADA_MAP_TILE_URL is set
    addressLookup: false,       // becomes true once the National Address adapter is built and ARCADA_SPL_KEY is set
    zatca: zatcaMode(env),      // 'off' until credentials are added
  };
}
