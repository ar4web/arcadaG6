// Integration layer. The browser never holds credentials. A server (or your backend) reads the
// environment variables named below and reports, per connector, whether it is configured.
// Until then every connector stays "not configured" and the preview builders run as dry runs:
// they produce the rows that would be sent, and nothing is submitted.
import { totalWage, type Employee } from './data.ts';
import { gosi, gosiTrackFor } from './ksa.ts';
import { validSaudiIban } from './labour.ts';
import { CLOSED_STATUSES } from './status.ts';

export type ConnectorId = 'qiwa' | 'gosi' | 'mudad' | 'muqeem' | 'zatca';
export interface Connector {
  id: ConnectorId;
  name: string;
  purpose: string;
  /** Environment variable NAMES the server reads. Values are never stored in the app or the browser. */
  credentialEnv: string[];
  /** Official portal the endpoints must be confirmed against before going live. */
  officialPortal: string;
}

export const connectors: Connector[] = [
  { id: 'qiwa', name: 'Qiwa', purpose: 'Employment contracts, work permits and Nitaqat data.', credentialEnv: ['QIWA_CLIENT_ID', 'QIWA_CLIENT_SECRET', 'QIWA_BASE_URL'], officialPortal: 'Qiwa developer documentation' },
  { id: 'gosi', name: 'GOSI', purpose: 'Monthly contribution schedule for registered employees.', credentialEnv: ['GOSI_CLIENT_ID', 'GOSI_CLIENT_SECRET', 'GOSI_BASE_URL'], officialPortal: 'GOSI employer services' },
  { id: 'mudad', name: 'Mudad (WPS)', purpose: 'Wage protection file upload and status.', credentialEnv: ['MUDAD_CLIENT_ID', 'MUDAD_CLIENT_SECRET', 'MUDAD_BASE_URL'], officialPortal: 'Mudad portal' },
  { id: 'muqeem', name: 'Muqeem', purpose: 'Residency (iqama) and exit-reentry records.', credentialEnv: ['MUQEEM_CLIENT_ID', 'MUQEEM_CLIENT_SECRET', 'MUQEEM_BASE_URL'], officialPortal: 'Muqeem services' },
  { id: 'zatca', name: 'ZATCA (Fatoora)', purpose: 'E-invoice clearance and reporting.', credentialEnv: ['ZATCA_CSID', 'ZATCA_SECRET', 'ZATCA_BASE_URL'], officialPortal: 'ZATCA Fatoora portal' },
];

/** Connection state as reported by the server. The browser passes in what the server said. */
export type ConnectionState = 'not-configured' | 'configured' | 'live';
export function connectorState(id: ConnectorId, reported: Partial<Record<ConnectorId, ConnectionState>> = {}): ConnectionState {
  return reported[id] ?? 'not-configured';
}

export interface PreviewRow { employee: string; detail: string; amount?: number; issues: string[] }
export interface Preview { connector: ConnectorId; period: string; submitted: false; rows: PreviewRow[]; blocking: number }

/** Dry run: GOSI monthly schedule. Nothing is sent. */
export function gosiPreview(employees: Employee[], period: string): Preview {
  const rows = employees.filter(e => !CLOSED_STATUSES.includes(e.status)).map(e => {
    const wage = totalWage(e);
    const track = gosiTrackFor(e.startDate);
    const c = gosi(wage, e.nationality, track);
    const issues: string[] = [];
    if (!(wage > 0)) issues.push('Wage is missing');
    return { employee: e.name, detail: `${e.nationality}, ${track}, employee ${Math.round(c.employee)} / employer ${Math.round(c.employer)}`, amount: Math.round(c.employee + c.employer), issues };
  });
  return { connector: 'gosi', period, submitted: false, rows, blocking: rows.filter(r => r.issues.length).length };
}

/** Dry run: WPS salary rows. Shows what the bank file would carry. Not the official file format. */
export function wpsPreview(employees: Employee[], period: string): Preview {
  const rows = employees.filter(e => !CLOSED_STATUSES.includes(e.status)).map(e => {
    const wage = totalWage(e);
    const issues: string[] = [];
    const iban = (e.bankIban ?? '').replace(/\s+/g, '').toUpperCase();
    if (!iban) issues.push('Bank IBAN is missing');
    else if (!validSaudiIban(iban)) issues.push('Bank IBAN is not a valid Saudi IBAN');
    if (!(wage > 0)) issues.push('Wage is missing');
    return { employee: e.name, detail: iban ? `${iban.slice(0, 6)}…${iban.slice(-4)}` : 'No IBAN', amount: Math.round(wage), issues };
  });
  return { connector: 'mudad', period, submitted: false, rows, blocking: rows.filter(r => r.issues.length).length };
}
