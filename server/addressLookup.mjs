// National Address lookup, behind one interface. The UI calls only search(query); the adapter behind it can change
// without UI changes.
//   NATIONAL_ADDRESS_API_KEY unset     -> manual: no lookup, the user types the address.
//   NATIONAL_ADDRESS_API_KEY=mock       -> sample: fixed, clearly labelled test results (for development only).
//   any other value                     -> live adapter not built yet: manual, with a notice. No fake results are shown.
// Keys stay on the server. Nothing here is sent to the browser except search results.

const SAMPLE = [
  { title: 'Sample: Riyadh city centre', address: 'Sample address, Riyadh', city: 'Riyadh', lat: 24.7136, lng: 46.6753 },
  { title: 'Sample: Jeddah waterfront', address: 'Sample address, Jeddah', city: 'Jeddah', lat: 21.4858, lng: 39.1925 },
  { title: 'Sample: Dammam port area', address: 'Sample address, Dammam', city: 'Dammam', lat: 26.4207, lng: 50.0888 },
];

const MANUAL_NOTICE = 'Address lookup is off. Enter the address by hand.';

export function createAddressLookup(env = process.env) {
  const key = String(env.NATIONAL_ADDRESS_API_KEY ?? '').trim();
  if (!key) return { mode: 'manual', search: async () => ({ mode: 'manual', results: [], notice: MANUAL_NOTICE }) };
  if (key === 'mock') {
    return {
      mode: 'sample',
      search: async (query) => {
        const q = String(query ?? '').trim().toLowerCase().slice(0, 80);
        const results = q ? SAMPLE.filter(r => r.city.toLowerCase().includes(q) || r.title.toLowerCase().includes(q)) : [];
        return { mode: 'sample', results, notice: 'Sample results only. Not real addresses.' };
      },
    };
  }
  return { mode: 'manual', search: async () => ({ mode: 'manual', results: [], notice: 'Live address lookup is not connected yet. Enter the address by hand.' }) };
}
