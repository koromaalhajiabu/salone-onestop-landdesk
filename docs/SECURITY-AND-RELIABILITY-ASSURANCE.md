# LandDesk Security & Reliability Assurance

Assessment date: 4 December 2026  
Environment: Salone OneStop Land Services pilot  
Database project: `pytfjomehpdmryetxtlo`  
Status: technical controls reviewed; live role-by-role acceptance, restore rehearsal and institutional approvals remain outstanding.

This report records engineering checks, not a security certification, independent penetration test, statutory approval or permission to process real land records.

## Verified database controls

The Supabase project was responding normally during the review. The following checks were inspected against the connected database:

- Row Level Security is enabled on all 14 application tables in the `public` schema.
- The `anon` role has no direct SELECT, INSERT, UPDATE or DELETE privileges on those application tables.
- The `land-service-documents` bucket is private and is configured for PDF, JPEG and PNG files up to 10 MB.
- Storage object policies are limited to authenticated case access; no `anon` or `PUBLIC` object policy was found.
- Applicant and assigned-staff predicates are present in application and document read policies.
- Application updates are restricted to workflow fields. Applicants, workspace IDs, service IDs and reference codes are not updateable by the authenticated client.
- Document review fields can be updated, but storage paths, parent application IDs, workspace IDs, uploader IDs, MIME type and file size cannot be changed by the authenticated client.
- Decision, recommendation, event and assignment-history tables do not grant direct authenticated writes.
- Private `SECURITY DEFINER` routines use an empty `search_path`. Default `PUBLIC EXECUTE` grants have now been revoked, with explicit grants retained for the authenticated routines the app uses.
- The supervisor decision routine contains a separation-of-duties check that prevents the same user who made a recommendation from recording its decision.

The read-only SQL assurance query is stored at `supabase/checks/security-invariants.sql`. It was run against the connected database after the function-grant hardening migration: **14 of 14 database invariant checks passed**. The query checks metadata, grants, policies and function definitions; it does not impersonate two real authenticated accounts.

## Role access expectations

| Role | Intended access | Explicit restriction |
|---|---|---|
| Applicant | Submit and read own requests, own supporting documents, case events and notifications | Must not read or change another applicant's records |
| Officer | Read assigned cases and perform permitted review/status actions; submit a recommendation | Must not assign cases, record supervisor decisions or change case ownership/document storage identity |
| Reviewer | Read assigned cases, perform review actions and submit a recommendation | Must not record the supervisor decision on their own recommendation |
| Owner / Admin | Manage the workspace, view workspace cases, assign eligible staff and record separate supervisor decisions | Must not bypass separation of duties or access other workspaces |
| Auditor | Read permitted workspace cases, documents and audit history | Read-only; no case, document, assignment or decision writes |
| Platform Super Admin | Manage platform/workspace administration and permitted aggregate/member views | Platform status alone does not grant access to applicant case contents |

## Required live acceptance tests — not yet completed

Run these tests with fictional records and dedicated test accounts only. Do not upload real deeds, identity documents, parcel identifiers or personal data for testing.

1. Create two test applicants, A and B. Applicant A creates a fictional request. Confirm A can read it; B cannot see it in the application list and receives no data when querying its known record ID.
2. Confirm B cannot read A's document metadata, download A's private Storage object or obtain a valid signed URL for it.
3. Confirm a staff member who is not assigned to a case cannot read or update it. Assign a separate Officer and confirm the permitted assigned-case view works.
4. Confirm an Auditor can read permitted records but cannot update application status, upload/review documents, assign cases or record decisions.
5. Have an Officer submit a recommendation. Confirm the same account cannot record a decision. A distinct Owner/Admin account should be able to record a decision once the institution-approved workflow is configured.
6. Confirm a Platform Super Admin without workspace membership cannot open applicant case contents solely by virtue of the platform role.
7. Confirm notifications are visible and markable as read only by their recipient.
8. Test logout, account recovery, expired signed URLs and revoked workspace membership with the dedicated accounts.

Record the test account identifiers, test time, role, expected result, actual result and evidence reference. Never store passwords or recovery codes in the test report.

## Frontend hardening (completed this review)

- **Content-Security-Policy:** `index.html` now ships a `<meta>` CSP with no `unsafe-inline` exception: `script-src`, `style-src`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, and a documented `connect-src` allowlist limited to this Supabase project and the pinned `esm.sh` module URL. Every inline `<script>` body, inline event-handler attribute (`onclick=`, `onsubmit=`), and `style=""`/`.style.*` assignment was removed from the app shell and its scripts so the policy can be enforced without exceptions. `scripts/security-release-checks.mjs` and the GitHub Actions workflow now fail the build if any of these regress. Note: `frame-ancestors` cannot be enforced via `<meta>` (browsers ignore it there) and GitHub Pages cannot add the equivalent `X-Frame-Options`/`Content-Security-Policy` HTTP response header; enforcing anti-clickjacking at the HTTP layer requires fronting this origin with a host that can set response headers before an institutional go-live.
- **Password policy unified:** The sign-up, password-recovery and invitation-acceptance flows all now require a minimum of 12 characters (previously 8 on sign-up/recovery vs. 12 on invitations). Existing sign-in is unaffected — the 12-character minimum only applies to *choosing* a new password, so an existing account's shorter, pre-policy password still works for sign-in.
- **Static analysis:** A CodeQL workflow (`.github/workflows/codeql.yml`) now scans JavaScript on every push/PR to `main` and weekly on a schedule, using the `security-and-quality` query pack.
- **Governance files:** Added `SECURITY.md` (private vulnerability-disclosure process and contact) and `LICENSE` (proprietary; institutional review and evaluation permitted, no redistribution license granted).

These are code-level fixes verifiable from this repository; none of them substitute for the independent review, MFA rollout completion, restore rehearsal or institutional authorization steps below, which remain open.

## Open security actions

- **Leaked-password protection:** Supabase Security Advisor reported this control as disabled. Enable it in the project's Auth password-security settings and rerun the advisor. The current integration does not expose an Auth configuration write tool, so this dashboard setting is still a manual action. See the [Supabase password security guide](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
- **MFA rollout:** TOTP enrollment, sign-in challenge and factor management are implemented. A verified TOTP factor activates AAL2 checks for that privileged account in restrictive RLS policies and database write guards, including private Storage object access. Enforcement is per account, not global; accounts that have not enrolled remain usable. Supabase does not issue recovery codes, so each privileged account should verify a second authenticator on another device. Live browser testing and user enrollment remain outstanding. See the [Supabase MFA guide](https://supabase.com/docs/guides/auth/auth-mfa).
- **Independent review:** Conduct an independent penetration test against the chosen OWASP ASVS baseline before any real public-service data is processed.
- **Migration-history reconciliation:** The repository contains a supervisor-approval migration, but the connected database migration history did not list that file's version during this review, even though the related database objects are present. The service-department migration version also differs between the repository filename and the database history. Reconcile source migrations and database history before using automated schema push/reset workflows. Do not blindly reapply the missing file.
- **Role E2E testing:** The SQL invariant query passed, but it does not replace the two-account and role-specific browser tests above.
- **Restore evidence:** A restore rehearsal has not been performed. The backup runbook describes the procedure; it is not proof that recovery works.

## Release and deployment controls

The GitHub validation workflow now checks frontend module syntax, HTML IDs/navigation, CSS/PWA asset references, browser-bundle secret patterns, the private-function hardening migration and the presence of the SQL assurance checks.

The current GitHub Pages publishing configuration publishes from the repository's configured Pages source. A failing validation workflow is a visible failure, but repository branch protection / required status checks have not been configured by this change. For a true merge gate, require the `Validate LandDesk frontend / frontend-checks` check in repository rules before accepting changes to `main`.

Do not put database passwords, service-role keys, Storage object archives, applicant records or private exports in GitHub, public build artifacts or browser code. Only publish static frontend assets.

## Backup and recovery

The connected project uses the Supabase Free plan. Supabase documents that automatic daily database backups are provided for Pro, Team and Enterprise projects; Free projects should regularly export data and keep off-site backups. Storage object binaries are not included in database backups. The manual export, object manifest, restore rehearsal and recovery record are specified in [BACKUP-AND-RECOVERY-RUNBOOK.md](./BACKUP-AND-RECOVERY-RUNBOOK.md).

Minimum pilot discipline: export before every schema release and at least weekly while test data is in use; export the private Storage objects separately; encrypt and store both off-site; and rehearse a full database-plus-Storage restore before accepting approved real records. The first restore drill is still pending.

## Pilot boundary

Until the open items are closed and a responsible institution has given written authorization, LandDesk remains a proposal/pilot. It must not be described as an official Government service, title register, ownership verification service, statutory decision system or certified production platform.


## Pilot acceptance and evidence register

A restricted Pilot Acceptance & Testing Centre is now part of the application. It is available to platform super admins and workspace Owners/Admins. Evidence is scoped by workspace and guarded by database RLS. The register is append-only: authenticated users can read and insert permitted results, but cannot update or delete prior entries through the Data API. Each saved entry records the authenticated tester and database timestamp.

The centre defines ten manual scenarios covering applicant isolation, private document access, assignment scope, Officer access, Auditor read-only access, separation of duties, the platform-admin boundary, notification ownership, session lifecycle and workspace isolation. An operator must perform the browser actions using dedicated fictional accounts before recording a result. The interface explicitly says that a result is manually entered and not independently verified.

The database metadata security checks have been expanded to include RLS, table grants and authorization policies for the evidence register. Passing those structural checks does not mean the ten browser scenarios have passed. At initial release, every scenario remains **Not run** until actual test evidence is entered by an authorized tester.


## Privileged account MFA rollout

The Security & MFA page supports TOTP authenticator enrollment, QR/manual setup, verification, listing and removal of registered factors. Sign-in checks Supabase Auth assurance levels; when a verified factor is enrolled, the workspace remains hidden until the user completes the authenticator challenge.

Database enforcement is account-specific. Once a privileged account (Platform Super Admin, workspace Owner or Administrator) has a verified TOTP factor, restrictive policies protect all RLS-enabled public application tables and private Storage object metadata. Database write-guard triggers provide additional coverage for writes made through SECURITY DEFINER workflow routines. Accounts without a verified authenticator are not subject to the AAL2 restriction, allowing staged enrollment without locking out administrators.

No authenticator is enrolled automatically by this release. The primary account must enrol and verify a TOTP authenticator, then add and test a second authenticator on another device. Sign-out/sign-in challenge testing and a controlled AAL1 denial test remain outstanding. Supabase-issued recovery codes are not available; see PRIVILEGED-MFA-ROLLOUT.md.

The database policy protects new Storage API access and metadata operations. A signed download URL that was already issued remains usable until that URL expires; keep signed URL lifetimes short and revoke access through the existing case and membership controls.
