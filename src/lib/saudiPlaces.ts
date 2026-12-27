// Saudi Arabia: rough national bounds and approximate city centres for check-in sites.
// The admin can start from a city centre and adjust the coordinates to the exact site.
// server/attendance.mjs holds the same bounds; a unit test keeps them equal.
export const SAUDI_BOUNDS = { minLat: 16, maxLat: 32.2, minLng: 34.5, maxLng: 55.7 } as const;

// Approximate eastern and northern limits, so the UAE, Qatar and Kuwait coasts are not accepted.
// Rough: it blocks obvious mistakes, it is not a legal border check.
function eastLimit(lat: number): number {
  if (lat < 22.6) return 55.7;
  if (lat < 24.1) return 51.6 + (24.1 - lat) * 2.4;
  if (lat < 27.5) return 50.3;
  if (lat < 29.3) return 48.0;
  return 46.6;
}

export function inSaudiArabia(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng)
    && lat >= SAUDI_BOUNDS.minLat && lat <= SAUDI_BOUNDS.maxLat
    && lng >= SAUDI_BOUNDS.minLng && lng <= Math.min(SAUDI_BOUNDS.maxLng, eastLimit(lat));
}

export type SaudiCity = { name: string; region: string; lat: number; lng: number };

export const SAUDI_CITIES: SaudiCity[] = [
  { name: 'Riyadh', region: 'Riyadh Region', lat: 24.7136, lng: 46.6753 },
  { name: 'Al Kharj', region: 'Riyadh Region', lat: 24.1556, lng: 47.3119 },
  { name: 'Jeddah', region: 'Makkah Region', lat: 21.4858, lng: 39.1925 },
  { name: 'Makkah', region: 'Makkah Region', lat: 21.3891, lng: 39.8579 },
  { name: 'Taif', region: 'Makkah Region', lat: 21.2703, lng: 40.4158 },
  { name: 'Madinah', region: 'Madinah Region', lat: 24.5247, lng: 39.5692 },
  { name: 'Yanbu', region: 'Madinah Region', lat: 24.0895, lng: 38.0618 },
  { name: 'Dammam', region: 'Eastern Province', lat: 26.4207, lng: 50.0888 },
  { name: 'Khobar', region: 'Eastern Province', lat: 26.2172, lng: 50.1971 },
  { name: 'Jubail', region: 'Eastern Province', lat: 27.0046, lng: 49.6225 },
  { name: 'Hofuf (Al Ahsa)', region: 'Eastern Province', lat: 25.3648, lng: 49.5862 },
  { name: 'Buraidah', region: 'Al-Qassim Region', lat: 26.326, lng: 43.975 },
  { name: 'Hail', region: 'Hail Region', lat: 27.5114, lng: 41.7208 },
  { name: 'Tabuk', region: 'Tabuk Region', lat: 28.3838, lng: 36.555 },
  { name: 'Abha', region: 'Asir Region', lat: 18.2164, lng: 42.5053 },
  { name: 'Khamis Mushait', region: 'Asir Region', lat: 18.3, lng: 42.7333 },
  { name: 'Jazan', region: 'Jazan Region', lat: 16.8892, lng: 42.5611 },
  { name: 'Najran', region: 'Najran Region', lat: 17.4924, lng: 44.1277 },
  { name: 'Al Jouf (Sakaka)', region: 'Al Jouf Region', lat: 29.9697, lng: 40.2064 },
  { name: 'Arar', region: 'Northern Borders Region', lat: 30.9753, lng: 41.0381 },
  { name: 'Al Baha', region: 'Al Bahah Region', lat: 20.0129, lng: 41.4677 },
];
