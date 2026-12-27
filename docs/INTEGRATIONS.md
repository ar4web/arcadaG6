# Integrations: how to connect (for the owner or backend team)

Status: the connection layer is built. No live connection is made, because credentials and provider API access are not in this workspace.

## Rules
- Credentials are never entered in the app and never stored in the browser. The server or backend holds them as environment variables.
- Endpoints are not hard-coded. Each connector reads a `*_BASE_URL` variable. Confirm endpoints and payload formats against the official documentation before going live.
- Until the server reports `live` for a connector, the app shows "not configured" and the previews run as dry runs (`submitted: false`).

## Connectors (src/lib/integrations.ts)

| Connector | Purpose | Environment variables (names only) | Official source to confirm against |
|---|---|---|---|
| Qiwa | Contracts, work permits, Nitaqat data | QIWA_CLIENT_ID, QIWA_CLIENT_SECRET, QIWA_BASE_URL | Qiwa developer documentation |
| GOSI | Monthly contribution schedule | GOSI_CLIENT_ID, GOSI_CLIENT_SECRET, GOSI_BASE_URL | GOSI employer services |
| Mudad (WPS) | Wage protection file upload and status | MUDAD_CLIENT_ID, MUDAD_CLIENT_SECRET, MUDAD_BASE_URL | Mudad portal |
| Muqeem | Residency and exit-reentry records | MUQEEM_CLIENT_ID, MUQEEM_CLIENT_SECRET, MUQEEM_BASE_URL | Muqeem services |
| ZATCA (Fatoora) | E-invoice clearance and reporting | ZATCA_CSID, ZATCA_SECRET, ZATCA_BASE_URL | ZATCA Fatoora portal |

## Dry-run previews (built and tested)
- `gosiPreview(employees, period)`: the monthly GOSI rows per active employee, with track and employee/employer shares. Flags a missing wage.
- `wpsPreview(employees, period)`: the salary rows a WPS file would carry, with the IBAN masked. Flags a missing IBAN or an invalid Saudi IBAN, and blocks the run while any issue is open. This is not the official bank file format. Confirm the format with the bank and Mudad before building the file.

## What to provide to connect
1. Provider credentials for each connector you use (client ID and secret, or the ZATCA certificate and secret), set as environment variables on the server.
2. The base URL for each connector from its official documentation.
3. Confirmation of the payload format for the WPS file and the GOSI schedule from the bank and the provider.

## Not built yet
- The server proxy that holds the credentials and makes the calls. It needs the credentials and the provider specs to be written correctly.
- The live payload builders for each connector. They depend on the official formats.
