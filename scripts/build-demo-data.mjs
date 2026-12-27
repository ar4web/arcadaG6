// Writes server/demo-data.json from the client seed data, so the server and the browser share one demo dataset.
import { writeFileSync } from 'node:fs';
import { seedEmployees, seedLeave, seedCandidates, seedDocuments, seedTransfers } from '../src/lib/data.ts';
const state = {
  'arcada-people-v1': seedEmployees,
  'arcada-leave-v1': seedLeave,
  'arcada-candidates-v1': seedCandidates,
  'arcada-documents-v1': seedDocuments,
  'arcada-transfers-v1': seedTransfers,
};
writeFileSync(new URL('../server/demo-data.json', import.meta.url), JSON.stringify(state));
console.log('wrote server/demo-data.json:', Object.entries(state).map(([k, v]) => `${k}=${v.length}`).join(', '));
