// Writes server/demo-data.json from the client seed data, so the server and the browser share one demo dataset.
import { writeFileSync } from 'node:fs';
import { seedEmployees, seedLeave, seedCandidates, seedDocuments, seedTransfers } from '../src/lib/data.ts';

// Client companies (Vendor role). A client has sites; its Vendor account sees only its own workers, contracts,
// and invoices. Workers link to a client company and a site through clientId and siteId.
const CLIENTS = [
  { id: 'CLI-1001', name: 'Gulf Logistics Co.', sites: [{ id: 'SITE-RUH-1', name: 'Riyadh warehouse', city: 'Riyadh' }, { id: 'SITE-JED-1', name: 'Jeddah hub', city: 'Jeddah' }] },
  { id: 'CLI-1002', name: 'Eastern Hospitality Group', sites: [{ id: 'SITE-DMM-1', name: 'Dammam hotel', city: 'Dammam' }] },
];
const CLIENT_WORKERS = {
  'EMP-1001': ['CLI-1001', 'SITE-RUH-1'], 'EMP-1005': ['CLI-1001', 'SITE-RUH-1'], 'EMP-1002': ['CLI-1001', 'SITE-JED-1'],
  'EMP-1003': ['CLI-1002', 'SITE-DMM-1'], 'EMP-1006': ['CLI-1002', 'SITE-DMM-1'],
};
const CLIENT_CONTRACTS = [
  { id: 'CTR-2026-01', clientId: 'CLI-1001', kind: 'Contract', title: 'Warehouse and hub staffing 2026', status: 'Active', startDate: '2026-01-01', endDate: '2026-12-31', value: 180000 },
  { id: 'QUO-2027-01', clientId: 'CLI-1001', kind: 'Quotation', title: 'Jeddah hub expansion', status: 'Draft', startDate: '2027-01-01', endDate: '2027-06-30', value: 96000 },
  { id: 'CTR-2026-02', clientId: 'CLI-1002', kind: 'Contract', title: 'Hotel front-of-house staffing', status: 'Active', startDate: '2026-03-01', endDate: '2027-02-28', value: 120000 },
];
const CLIENT_BILLING = [
  { id: 'INV-2026-10-001', clientId: 'CLI-1001', number: 'INV-2026-10-001', period: '2026-10', issuedOn: '2026-11-01', dueOn: '2026-12-01', amount: 15000, vat: 2250, total: 17250, status: 'Paid' },
  { id: 'INV-2026-11-001', clientId: 'CLI-1001', number: 'INV-2026-11-001', period: '2026-11', issuedOn: '2026-12-01', dueOn: '2026-12-31', amount: 15000, vat: 2250, total: 17250, status: 'Issued' },
  { id: 'INV-2026-11-002', clientId: 'CLI-1002', number: 'INV-2026-11-002', period: '2026-11', issuedOn: '2026-12-01', dueOn: '2026-12-31', amount: 10000, vat: 1500, total: 11500, status: 'Issued' },
];

const people = seedEmployees.map(p => {
  const link = CLIENT_WORKERS[p.id];
  return link ? { ...p, clientId: link[0], siteId: link[1] } : p;
});
const state = {
  'arcada-people-v1': people,
  'arcada-leave-v1': seedLeave,
  'arcada-candidates-v1': seedCandidates,
  'arcada-documents-v1': seedDocuments,
  'arcada-transfers-v1': seedTransfers,
  'arcada-clients-v1': CLIENTS,
  'arcada-client-contracts-v1': CLIENT_CONTRACTS,
  'arcada-client-billing-v1': CLIENT_BILLING,
};
writeFileSync(new URL('../server/demo-data.json', import.meta.url), JSON.stringify(state));
console.log('wrote server/demo-data.json:', Object.entries(state).map(([k, v]) => `${k}=${v.length}`).join(', '));
