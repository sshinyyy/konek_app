# Konek Barangay

Resident profiling, online document requests, staff processing, certificate generation, and public QR verification for Barangay Banonong, Dapitan City. The system is built with Next.js App Router, JavaScript, Tailwind CSS, Prisma, PostgreSQL, and an S3-compatible private bucket.

## Requirements

- Node.js 20.9 or newer
- PostgreSQL 14+ (Supabase is supported)
- A private S3-compatible bucket with provider-managed encryption enabled
- Upstash Redis REST credentials for distributed production rate limiting
- HTTPS public URL for production certificate verification

## Configure and run locally

1. Copy `.env.example` to `.env` and configure both PostgreSQL URLs, the independent session, encryption, and IP-hashing secrets, the public app URL, S3 credentials, and Upstash credentials. Generate a 32-byte AES key with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and a session secret with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`. Keep secrets and recoverable encryption-key backups in a managed secret store; never paste their values into source control or support messages.
2. Using a trusted database administrator connection, create the non-owner runtime role and set its password without placing the password in source control:

   ```sql
   CREATE ROLE konek_app LOGIN;
   GRANT CONNECT ON DATABASE postgres TO konek_app;
   ```

   For `psql`, set the role password interactively with `\password konek_app`. Set `DATABASE_URL` to this account and `DIRECT_URL` to the separate migration-owner connection. The runtime role must not own the schema and must not have `BYPASSRLS`.
3. Install dependencies with `npm install`.
4. Apply the versioned schema and RLS migrations using the PostgreSQL **direct** connection:

   ```powershell
   npm run db:migrate
   ```

5. Set `ADMIN_EMAIL` and a unique `ADMIN_INITIAL_PASSWORD` of at least 16 characters. Bootstrap the first administrator once:

   ```powershell
   npm run db:seed
   ```

   Remove the bootstrap password from the environment after setup. The seed will not reset an existing account.
6. Run `npm run dev` and open `http://localhost:3000`.

Keep the bucket private; the application generates short-lived signed URLs for each file. Supabase Storage's S3-compatible API does not support the S3 `PutBucketCors` operation or `x-amz-server-side-encryption` request header. Do not add unsupported S3 encryption headers to uploads; Supabase manages storage encryption.

New installations default to Barangay Banonong, Dapitan City, Zamboanga del Norte. The identity migration changes defaults only and deliberately does not overwrite an existing `BarangaySettings` row. Before issuing any real document, an authorized administrator must review and save the actual barangay name, municipality, province, captain name, office address, contact number, certificate validity, seal, and signature in `/admin`. Request receipts and certificates use the saved settings.

`DIRECT_URL` is used for schema migrations and must have permission to create tables, functions, policies, and grant privileges. Before migration, provision a `konek_app` database role with a strong secret; the RLS migration grants that role runtime table access. Set `DATABASE_URL` to this role through the runtime pooler. It must **not own tables and must not have `BYPASSRLS`**; otherwise PostgreSQL intentionally bypasses row policies. Supabase service-role credentials bypass RLS and must not be used as the runtime database role. The RLS migration uses transaction-local `app.current_user_id` / `app.current_user_role` values, set by `withRlsContext` for protected resident data. Public QR lookups use a `SECURITY DEFINER` SQL function that returns only verified display fields and records the scan; only the `konek_app` runtime role can execute it directly, so public users must use the rate-limited application API.

## Security and privacy controls

- Resident profile name, date of birth, address, phone, civil status, and issued-recipient name are encrypted with AES-256-GCM before persistence. Passwords use bcrypt. Do not rotate `DATA_ENCRYPTION_KEY` without an audited data re-encryption plan and recoverable key backup.
- Resident registration requires Purok/Sitio and allows an optional street; it does not collect house or unit numbers, and residents do not select a barangay, city, or province. Resident mobile numbers use 11 digits. New accounts remain inactive until authorized staff review the submitted profile and approve the account.
- Staff profile names and contact numbers are encrypted with AES-256-GCM; staff can update their own name, job title, and contact number in the staff workspace.
- The `ADMIN` role represents the Barangay Secretary, who manages staff accounts and barangay settings and reviews resident profiles. `STAFF` represents authorized barangay office personnel and assisting Barangay Kagawads, who review/approve resident accounts and process document requests. Public registration can only create resident accounts. Administrators can create up to five administrator accounts total, including the bootstrap account; disabled administrator accounts continue to count toward the cap. Administrator creation is audited.
- Sessions are short-lived signed HTTP-only, `SameSite=Strict` cookies. Registration does not create a session: residents can sign in only after staff activates their account.
- Every protected server request rechecks that the account is active and that its stored role still matches the session, so disabling an account or changing its role invalidates the old session on its next server request. The Next.js Proxy performs only an optimistic token check; authorization is enforced again by server pages and API handlers.
- Mutating routes validate payloads, check same-origin requests, and enforce ownership/role checks. Private S3 objects use short-lived presigned URLs; uploads are size/type constrained and marked complete only after checking the stored object.
- Resident profile updates and administrator access to individual resident profiles are recorded in the administrative activity log. Resident profile details are only returned by admin-authorized endpoints and are not cached.
- Supporting uploads are written first to the private `quarantine/` prefix and checked against actual file signatures and size/type metadata. They are streamed to a private ClamAV daemon using `INSTREAM`; only clean files are copied to `requirements/` and marked `CLEAN`. Infected files are rejected and deleted. Scanning fails closed: if the scanner is unavailable or unconfigured, upload completion and access to legacy unscanned files return an error rather than exposing the file. Local development can connect directly with `CLAMAV_HOST`, `CLAMAV_PORT`, and `CLAMAV_TIMEOUT_MS`. Vercel production can use the authenticated HTTPS gateway described below. Never expose the raw ClamAV daemon port to the public internet. Configure a private-bucket lifecycle rule to remove abandoned objects in `quarantine/`.
- Set `PERFORMANCE_LOGS=true` to emit low-cardinality JSON timing events for sign-in and request-list API calls. Events contain only operation names and durations, not account identifiers, credentials, or resident data. Keep logs access-controlled and apply the barangay's approved retention policy.
- New document requests are limited to Barangay Clearance, Certificate of Residency, and Certificate of Indigency. Barangay ID remains in the database enum only for legacy requests and cannot be newly submitted.
- Resident and staff dashboards render their first page of requests from authenticated, RLS-protected server queries; subsequent pages continue to use the paginated API. Do not cache these per-user responses across sessions.
- Login, registration, public QR verification, and upload URL creation use atomic fixed-window rate limits stored in Upstash Redis. Default limits are 10 login attempts/minute, 5 registrations/hour, 30 verifications/minute, and 10 upload URLs/hour. Each limit and window can be overridden with the matching `RATE_LIMIT_<NAME>_MAX` and `RATE_LIMIT_<NAME>_WINDOW_SECONDS` environment variables. Production requests fail closed with a 503 if Redis protection is unavailable or unconfigured.
- Issued PDFs are rendered server-side, stored in the private storage bucket, and embed a QR link containing a random bearer verification token. Only the token hash is stored in PostgreSQL. The token is not described as encrypted or digitally signed. Invalid, expired, revoked, and successful verification scans are recorded with a salted IP hash and bounded user-agent.
- The app adds HTTPS HSTS in production, no-referrer, frame and MIME protections, and disables caching for API responses. Configure private-bucket lifecycle/retention, backups, alerting, and provider agreements. These controls do not themselves establish legal compliance.
- These technical controls support a privacy-conscious RA 10173 implementation; they do **not** by themselves establish legal compliance. Before production use, the barangay must complete its privacy impact assessment, lawful-basis and notice review, retention/deletion schedule, processor agreements, data-subject request process, and breach-response procedures with its Data Protection Officer.

## Included routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Resident | Profile summary, requests for Barangay Clearance, Certificate of Residency, and Certificate of Indigency, supporting-file upload, status tracking, receipt and issued-document downloads |
| `/staff` | Staff / admin | Review/approve resident accounts, review requests, add rejection remarks, issue PDF/QR certificates, and record actions |
| `GET /api/v1/staff/residents` | Staff / admin | List resident accounts awaiting approval |
| `PATCH /api/v1/staff/residents/:id/activation` | Staff / admin | Approve a pending resident account |
| `GET/PATCH /api/v1/staff/profile` | Staff / admin | Read or update the signed-in staff member's own profile |
| `/admin` | Admin | Account and resident profile-change counts, staff account management, barangay setup, activity review |
| `/admin/administrator-account` | Admin | Create and review administrator accounts with a five-account total limit |
| `GET/POST /api/v1/admin/administrators` | Admin | List administrator accounts and create accounts within the five-account limit |
| `/admin/profile` | Admin | Update the administrator's encrypted name, job title, and contact number |
| `/admin/activity` | Admin | Review timestamped actions, actors, affected records, non-sensitive change details, and QR verification results |
| `/admin/residents` | Admin | Search resident accounts, filter by account status or sitio/purok, and open full profiles; profile views are audited |
| `/profile` | Resident | View/update encrypted resident profile |
| `/verify` | Public | Validate an issuance QR and show only authorized public document details |
| `POST /api/v1/auth/register` | Public | Resident registration |
| `POST /api/v1/auth/login`, `/logout` | Public / session | Session creation and termination |
| `GET/PATCH /api/v1/profile` | Resident | Read/update own profile |
| `GET/POST /api/v1/requests` | Session | Paginated request list or resident submission; later pages may set `includeSummary=false` to skip recomputing counts |
| `PATCH /api/v1/requests/:id/decision` | Staff / admin | Start review, reject with remarks, or issue an authenticated document |
| `POST /api/v1/uploads` | Resident | Create a short-lived signed supporting-file upload |
| `GET /api/v1/verify?token=…` | Public | Audit and check an opaque verification token |
| `/api/v1/admin/*` | Admin | Staff accounts, settings, assets, resident directory/profile data, metrics, and audit records |

## Operations

- `npm run db:generate` regenerates the Prisma client after schema changes.
- `npm run db:migrate` applies committed Prisma migrations to the configured direct database.
- `npm run lint`, `npm test`, and `npm run build` validate the application.
- `npm run test:staging` runs the PostgreSQL RLS integration test only when `RUN_STAGING_RLS_TESTS=true`. Use only after confirming `.env` points to a disposable non-production database.
- `npm run test:e2e` runs Playwright in Chromium. It always exercises the public verification form and only creates/cleans synthetic resident, staff, and request records when `RUN_STAGING_E2E=true`; use only with the confirmed non-production database.
- Install the browser once with `npx playwright install chromium`. Local development can connect to ClamAV over a private network; Vercel production can use the HTTPS gateway below. This integration speaks the ClamAV daemon `INSTREAM` TCP protocol and fails closed if the daemon cannot be reached.
- Runtime API handlers use the Node.js runtime for Prisma, AES-GCM, PDF, and S3. Configure Vercel environment variables separately for Preview and Production; never use a production encryption key in Preview.
- Prisma schema and migrations are the source of truth for entity fields, database types, declared lengths, defaults, and relationships. Update diagrams and data dictionaries from those definitions; do not infer lengths from generic `VARCHAR` or `TEXT` labels.

### Windows-hosted ClamAV gateway for Vercel

Use this only if the Windows PC is always on and you can configure DNS, the router, and Windows Firewall. The gateway sends uploaded files directly to your PC over HTTPS. ClamAV itself stays bound to localhost; do not forward ports `3310` or `8080`.

1. Make sure ClamAV is listening on `127.0.0.1:3310`. If you already have a working ClamAV service there, keep using it. Otherwise, you can start a container bound to loopback:

   ```powershell
   docker run -d --name clamav --restart unless-stopped -p 127.0.0.1:3310:3310 clamav/clamav:stable
   ```

   ClamAV needs several GB of RAM and may take a few minutes on first start while it downloads signatures. Do not start a second service if one is already using port `3310`.
2. Use a domain you control (or a dynamic-DNS name) and point its DNS record to your router's public IP. In the router, forward inbound TCP ports `80` and `443` to the Windows PC. Allow those ports through Windows Firewall. Do **not** create forwarding rules for `3310` or `8080`.
3. Install Caddy for Windows. Copy `scanner-gateway/Caddyfile.example` to `scanner-gateway/Caddyfile`, replace `scanner.example.org` with your domain, then run Caddy from the repository root:

   ```powershell
   caddy run --config scanner-gateway/Caddyfile --adapter caddyfile
   ```

   Caddy obtains and renews the HTTPS certificate. Your domain must resolve publicly to the router, and ports `80` and `443` must reach Caddy.
4. Generate a random gateway token on the PC:

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64url'))"
   ```

   Keep the output private. Start the gateway in another PowerShell window, enter that token when prompted, and keep this process running:

   ```powershell
   $env:CLAMAV_HOST = "127.0.0.1"
   $env:CLAMAV_PORT = "3310"
   $env:SCANNER_PROXY_TOKEN = Read-Host "Scanner gateway token"
   node scanner-gateway/server.mjs
   ```

5. Authenticate the Vercel CLI, set the production gateway URL and the same token, then deploy:

   ```powershell
   vercel login
   vercel env add CLAMAV_SCAN_URL production
   vercel env add CLAMAV_SCAN_TOKEN production
   vercel --prod
   ```

   Set `CLAMAV_SCAN_URL` to `https://<your-domain>/scan`. `CLAMAV_SCAN_TOKEN` is a secret; do not commit it, paste it into chat, or put it in a URL. Set the same token as `SCANNER_PROXY_TOKEN` on the PC. The Vercel app uses the HTTPS gateway when both variables are configured.

6. Keep the PC awake, Docker/ClamAV running, and the gateway process running. Test from the deployed site with a harmless image. A failed scanner connection continues to fail closed; the uploaded file stays quarantined.

This setup exposes only an HTTPS endpoint protected by a random bearer token; the ClamAV TCP daemon and gateway's local HTTP port remain inaccessible from the internet. If your ISP uses carrier-grade NAT, port forwarding will not work, and this PC cannot be reached from Vercel through this method.

## Validation and release checklist

Run `npm run lint`, `npm test`, and `npm run build` locally before release. Apply schema changes only after reviewing the migration and using an authorized non-production database first. Never run smoke tests against production resident data.

### Safe preview smoke test

Use a dedicated preview deployment with isolated database/storage resources, synthetic resident details, and a test staff account:

1. Register a test resident, confirm the account is pending, approve it from the staff workspace, then sign in and confirm the resident profile loads and can be updated.
2. Submit a request using synthetic information and the approved EICAR test file only in an isolated non-production scanner environment. Confirm it remains private in quarantine until signature, size/type, and malware checks finish.
3. Confirm a clean upload is marked `CLEAN` and available only to authorized staff. Confirm the EICAR test file is rejected/deleted, and scanner outages fail closed. Confirm invalid, mismatched, and oversized files are blocked.
4. Sign in as test staff; review the request. Test rejection with remarks, then use a separate request to issue a document.
5. Download the request receipt and issued PDF; confirm both use the saved Banonong settings and the issued document contains a QR verification link.
6. Verify the QR token and check that only intended public details are returned. Repeat with an invalid token and confirm the invalid result is logged without disclosing resident profile data.
7. Disable the test staff account in the admin console and confirm its existing session can no longer access protected pages or APIs.
8. Exercise each configured rate limit using test requests and confirm excess attempts return HTTP 429 with `Retry-After`. Do not run high-volume load tests against shared services.
9. Delete synthetic test accounts/records and uploaded objects using the approved preview cleanup procedure.

The automated browser flow creates unique `example.test` resident/staff accounts and one synthetic request, then removes the request, its audit rows, the test accounts, and their profiles in a `finally` cleanup. Run it only against the explicitly confirmed disposable staging environment; it does not upload files or issue certificates.

### Authorized production readiness checks

Before production use, a designated administrator must verify the Vercel Production environment variables, database role/RLS behavior, encryption-key backup and restore plan, ClamAV availability/signature updates, Upstash limits, private-bucket lifecycle and access policies, and Banonong certificate settings. An authorized operator should perform a limited smoke test only with approved synthetic/test accounts and a documented cleanup plan. Do not issue a real certificate or use actual resident information as a deployment test.

### Isolated backup-restore validation

Run restore drills only in a separate disposable project/database and private storage location. Never point a restore command or provider restore workflow at Production.

1. Select a recent provider-managed backup and record its timestamp and integrity metadata without downloading resident content to an unmanaged device.
2. Create an isolated restore target with production network access disabled and synthetic-only access credentials.
3. Restore using the database/storage provider's documented workflow; do not overwrite or rename the production database.
4. Verify schema/migration state, RLS behavior using non-production test accounts, application health, and a synthetic file round-trip. Do not inspect actual resident records.
5. Record duration and pass/fail results without storing secrets or resident data, then delete the isolated restore and temporary credentials.
6. Escalate failed or incomplete restores to the designated database/storage administrator before relying on backups for recovery.

The Barangay Data Protection Officer must finalize the privacy notice and determine applicable lawful bases, retention/deletion schedule, provider agreements, data-subject request procedures, backup/recovery, access-review, and breach-response processes before real resident data is processed. This software does not certify compliance with RA 10173.
