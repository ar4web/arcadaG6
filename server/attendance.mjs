// Attendance with geofencing. The server makes every decision: it uses its own clock (Riyadh time,
// UTC+3, no daylight saving) and the saved sites and rules, so a browser cannot change them.
// The position comes from the device. A device can lie about its position, so the record
// stores the distance and accuracy it reported; the rules stop check-ins that are imprecise or far away.

export const ATTENDANCE_SETTINGS_KEY = 'arcada-attendance-settings-v1';
export const ATTENDANCE_RECORDS_KEY = 'arcada-attendance-v1';
const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;
const EARTH_RADIUS_M = 6371000;

export const DEFAULT_ATTENDANCE_RULES = Object.freeze({
  workStart: '08:00',       // check-ins after workStart + grace are marked Late
  workEnd: '17:00',
  graceMinutes: 10,
  maxAccuracyM: 50,         // device-reported accuracy (metres) above this is refused
  allowOutsideWithReason: true, // outside the radius only with a written reason, flagged for review
});

/** Great-circle distance in metres between two points given as degrees. */
export function haversineMeters(lat1, lng1, lat2, lng2) {
  const toRad = d => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** Clean saved sites: only valid coordinates and a radius from 20 to 2000 m. */
// Rough national bounds of Saudi Arabia (same numbers as src/lib/saudiPlaces.ts).
export const SAUDI_BOUNDS = Object.freeze({ minLat: 16, maxLat: 32.2, minLng: 34.5, maxLng: 55.7 });
// Approximate eastern and northern limits, so the UAE, Qatar and Kuwait coasts are not accepted.
// Rough: it blocks obvious mistakes, it is not a legal border check.
function eastLimit(lat) {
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

// A site needs an id, a name and coordinates inside Saudi Arabia. Address and city are optional.
// Radius defaults to 150 m. Shift start and end are optional per site; empty means the company hours apply.
export function cleanSites(raw) {
  if (!Array.isArray(raw)) return [];
  const hhmm = v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)) ? String(v) : null);
  return raw
    .filter(s => s && typeof s === 'object')
    .map(s => ({
      id: String(s.id ?? ''),
      name: String(s.name ?? '').trim().slice(0, 80),
      address: String(s.address ?? '').trim().slice(0, 200),
      city: String(s.city ?? '').trim().slice(0, 60),
      lat: Number(s.lat),
      lng: Number(s.lng),
      radiusM: Math.min(2000, Math.max(20, Number(s.radiusM) || 150)),
      workStart: hhmm(s.workStart),
      workEnd: hhmm(s.workEnd),
    }))
    .filter(s => s.id && s.name && inSaudiArabia(s.lat, s.lng));
}

export function cleanRules(raw) {
  const r = { ...DEFAULT_ATTENDANCE_RULES, ...(raw && typeof raw === 'object' ? raw : {}) };
  const hhmm = v => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v)) ? String(v) : null);
  return {
    workStart: hhmm(r.workStart) ?? DEFAULT_ATTENDANCE_RULES.workStart,
    workEnd: hhmm(r.workEnd) ?? DEFAULT_ATTENDANCE_RULES.workEnd,
    graceMinutes: Math.min(120, Math.max(0, Number(r.graceMinutes) || 0)),
    maxAccuracyM: Math.min(1000, Math.max(5, Number(r.maxAccuracyM) || DEFAULT_ATTENDANCE_RULES.maxAccuracyM)),
    allowOutsideWithReason: Boolean(r.allowOutsideWithReason),
  };
}

/** Riyadh calendar date (YYYY-MM-DD) and minutes since midnight for a moment in time. */
export function riyadhClock(date) {
  const local = new Date(date.getTime() + RIYADH_OFFSET_MS);
  return {
    date: local.toISOString().slice(0, 10),
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

const toMinutes = hhmm => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/**
 * Decide one check-in or check-out. Returns { ok: true, record } or { ok: false, status, error }.
 * `input` = { action: 'in' | 'out', lat, lng, accuracy, reason }.
 * `records` = all attendance records; only this employee's records for the same Riyadh date count.
 */
// Location is a signal, not proof. Suspicious punches are kept and marked for HR review (never silently trusted).
const WEAK_GPS_M = 25;            // accuracy worse than this is flagged (still accepted up to the rule limit)
const MAX_TRAVEL_KMH = 250;       // faster than this between two punches is flagged as impossible travel
const IP_WINDOW_MIN = 30;         // an IP change within this many minutes is flagged

export function evaluateCheck({ employeeId, input, sites, rules, records, now, id, ip = null, deviceId = null }) {
  const action = input?.action;
  if (action !== 'in' && action !== 'out') return { ok: false, status: 400, error: 'Choose check in or check out.' };
  const cleanedSites = cleanSites(sites);
  // With no sites set up, check-in is refused, but check-out is still allowed so nobody is left stuck in an open session.
  const noSites = cleanedSites.length === 0;
  if (noSites && action === 'in') return { ok: false, status: 400, error: 'No check-in location is set up yet. Ask your administrator.' };

  const lat = Number(input.lat);
  const lng = Number(input.lng);
  const accuracy = Number(input.accuracy);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return { ok: false, status: 400, error: 'Your device did not send a valid location. Allow location access and try again.' };
  }
  const cleanedRules = cleanRules(rules);
  if (!Number.isFinite(accuracy) || accuracy > cleanedRules.maxAccuracyM) {
    const shown = Number.isFinite(accuracy) ? `±${Math.round(accuracy)} m` : 'unknown';
    return { ok: false, status: 400, error: `Your location is not precise enough (${shown}). Move near a window or outdoors and try again.` };
  }

  const clock = riyadhClock(now);
  const today = (records ?? []).filter(r => r.employeeId === employeeId && r.date === clock.date).sort((a, b) => a.at.localeCompare(b.at));
  const last = today[today.length - 1];
  const open = last?.type === 'in';
  if (action === 'in' && open) return { ok: false, status: 409, error: 'You are already checked in.' };
  if (action === 'out' && !open) return { ok: false, status: 409, error: 'You are not checked in.' };

  // Nearest site decides whether the device is inside the area. With no sites, the check-out cannot be verified and is flagged.
  let nearest = null;
  for (const site of cleanedSites) {
    const d = haversineMeters(lat, lng, site.lat, site.lng);
    if (!nearest || d < nearest.distanceM) nearest = { site, distanceM: d };
  }
  const inside = noSites ? false : nearest.distanceM <= nearest.site.radiusM;
  const reason = String(input.reason ?? '').trim().slice(0, 200);
  if (!noSites && !inside && !(cleanedRules.allowOutsideWithReason && reason.length >= 5)) {
    return {
      ok: false,
      status: 400,
      requiresReason: cleanedRules.allowOutsideWithReason,
      error: `You are ${nearest.distanceM >= 1000 ? `${(nearest.distanceM / 1000).toFixed(1)} km` : `${Math.round(nearest.distanceM)} m`} from ${nearest.site.name || 'the check-in point'}, outside the ${nearest.site.radiusM} m area.${cleanedRules.allowOutsideWithReason ? ' Give a short reason to check in from here; it is flagged for review.' : ''}`,
    };
  }

  // Trust signals, from the punch and from the employee's previous punch.
  const flags = [];
  if (accuracy > WEAK_GPS_M) flags.push('weak-gps');
  const prev = (records ?? []).filter(r => r.employeeId === employeeId).sort((a, b) => a.at.localeCompare(b.at)).pop();
  if (prev) {
    const minutes = (now.getTime() - Date.parse(prev.at)) / 60000;
    if (Number.isFinite(prev.lat) && Number.isFinite(prev.lng) && minutes > 0) {
      const km = haversineMeters(lat, lng, prev.lat, prev.lng) / 1000;
      if (km > 1 && (km / (minutes / 60)) > MAX_TRAVEL_KMH) flags.push('impossible-travel');
    }
    if (prev.deviceId && deviceId && prev.deviceId !== deviceId) flags.push('new-device');
    if (prev.ip && ip && prev.ip !== ip && minutes < IP_WINDOW_MIN) flags.push('ip-changed');
  }

  // Late is judged against the nearest site's shift when the site sets one, otherwise the company hours.
  const shiftStart = (nearest && nearest.site.workStart) || cleanedRules.workStart;
  let status;
  if (action === 'out') status = 'Checked out';
  else if (clock.minutes > toMinutes(shiftStart) + cleanedRules.graceMinutes) status = 'Late';
  else status = 'On time';
  if (noSites) status = `${status}, no site set (flagged)`;
  else if (!inside) status = `${status}, outside area (flagged)`;
  if (flags.length) status = `${status} (needs review)`;

  return {
    ok: true,
    record: {
      id,
      employeeId,
      date: clock.date,
      type: action,
      at: now.toISOString(),
      siteId: noSites ? '' : nearest.site.id,
      distanceM: noSites ? null : Math.round(nearest.distanceM),
      accuracyM: Math.round(accuracy),
      lat: Math.round(lat * 1e5) / 1e5,
      lng: Math.round(lng * 1e5) / 1e5,
      deviceId: deviceId ? String(deviceId).slice(0, 64) : null,
      ip: ip ? String(ip).slice(0, 64) : null,
      flags,
      review: flags.length ? 'pending' : 'none',
      status,
      reason: inside ? '' : (noSites ? 'No check-in site set' : reason),
    },
  };
}
