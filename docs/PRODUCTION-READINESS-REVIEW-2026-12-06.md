# LandDesk production-readiness review — 6 December 2026

**Product:** LandDesk — Land Access, Resettlement and Project Delivery Assurance  
**Developer:** Koroma Leone Tech  
**Review environment:** GitHub Pages frontend and Supabase project `pytfjomehpdmryetxtlo`  
**Release classification:** Demonstration / pre-pilot prototype  
**Release decision:** **NO-GO for confidential, personal or operational government records**

This review records the current technical evidence available from the connected repository and live Supabase project. It is not a penetration-test certificate, Government approval, legal opinion, data-protection assessment or production-readiness certification.

## 1. Findings that were verified

| Control | Live observation on 6 December 2026 | Meaning |
|---|---|---|
| Supabase project | Active and healthy; PostgreSQL 17.12; region eu-west-1 | Database is available, not institutionally approved |
| Public application tables | 24 of 24 have RLS enabled | Configuration baseline is present |
| Anonymous table access | No direct anonymous SELECT privilege on any of the 24 public application tables | Anonymous table reads are denied at the grant layer; policy semantics still need account-level tests |
| Workspace invitation table | RLS enabled; direct SELECT denied to anon and authenticated roles; access is through controlled RPCs | Invitation rows are not directly exposed through the Data API |
| Project evidence | Authenticated direct DELETE is revoked; activity table is not directly client-mutable | Append-only intent is reinforced by grants and triggers |
| Storage | Both `land-service-documents` and `landdesk-project-evidence` buckets are private; each has a 10 MB limit and permits PDF, JPEG and PNG | Private bucket posture is present; object-level isolation and expiry still require tests |
| Database security contract | `supabase/tests/landdesk_security_contract.sql` returned PASS on 6 December 2026 | Catalog/configuration checks passed; this is not a cross-account test |
| Invitation function | `send-workspace-invitation` is ACTIVE, version 2, with JWT verification enabled | Function deployment is configured to require an authenticated caller; actual invitation e-mail delivery remains untested |
| Current workspace snapshot | 1 organisation, 1 workspace member, 1 Platform Super Admin, 0 projects, 0 project members, 0 invitation records and 0 pilot test results | There are no separate role accounts or project records with which to prove role separation |
| Privileged MFA factors | The Owner account currently has three TOTP factors in `unverified` status and none in `verified` status | MFA enrolment has started, but activation and AAL2 protection are not confirmed |
| Supabase Security Advisor | Leaked-password protection is disabled | Open warning; Supabase documents this feature as available on Pro and above |
| Supabase Performance Advisor | 42 foreign-key relationships lack a covering index; 8 indexes are currently reported as unused | Review index coverage and query workload before adding/removing indexes |
| Backup and recovery | Runbook exists; no independently witnessed database-plus-Storage restore drill is recorded | Recovery capability has not been demonstrated |
| Independent assurance | No independent penetration test or OWASP ASVS assessment is recorded | Security assurance is incomplete |
| Source control | SECURITY.md records that branch protection and required status checks are not configured | Change-management controls remain open |
| Hosting | Static GitHub Pages frontend plus Supabase Free | Demonstration setup only; not approved for confidential production data |

### MFA implementation correction

The 6 December review found that the frontend displayed only the verified-factor subset returned by `listFactors()`. It consequently hid unfinished authenticator enrolments. The remove-factor handler also referenced the factor variable incorrectly. The application has been updated to read the full factor list, display pending TOTP factors and correct the removal handler.

The start-enrolment flow now generates a unique device name and exposes errors in the visible security panel. These changes improve the enrolment workflow but do not verify an authenticator on the user's behalf. Only the user's successful TOTP verification can change a factor to `verified` and elevate the session to AAL2.

## 2. What is safe to use now

The current release may be used for:
- Demonstrations using fictional or synthetic data.
- Developer testing with named non-sensitive accounts.
- Review of the project register, project work items, consultation follow-ups, RAP/LRP commitment tracking and evidence metadata.
- Institutional discovery workshops and fit-gap assessment.

The current release must not be used for:
- Real affected-person or household identity records.
- NIN, bank details, biometrics, identity-document images or confidential complaints.
- Real land-title records, cadastral data, legal ownership decisions, valuation amounts or compensation information.
- Confidential Ministry, district, community or project-proponent documents.
- Official public-service transactions or statutory decisions.

LandDesk is a project-level coordination and assurance workspace. It is not a land registry, title system, cadastral authority, statutory grievance mechanism, compensation approval system or replacement for official records.

## 3. Required technical work before a controlled pilot

### A. Identity and access

- Complete and verify the Platform Super Admin's TOTP enrolment; confirm the factor is `verified` and the current session is AAL2.
- Clean up abandoned unverified factors after confirming the current authenticator works.
- Enrol and verify MFA for every privileged Owner/Administrator and Platform Super Admin.
- Create separate synthetic test accounts for each pilot role.
- Complete the invitation flow with a real test mailbox, including verified-email matching, invitation expiry, one-use acceptance, revocation and removal.
- Test role boundaries using direct API calls and known record IDs, not only hidden or visible interface controls.

### B. Authorisation and storage

- Test Project A versus Project B isolation with distinct authenticated accounts.
- Test Owner/Admin, Project Manager, Resettlement Lead, Social Safeguards Officer, Community Liaison, Document Controller and Project Auditor permissions.
- Test direct-ID access to project evidence, private Storage paths, signed-link expiry and revocation.
- Confirm all important privileged operations fail with an insufficient AAL and succeed only with the required verified AAL2 session.
- Review the 42 uncovered foreign-key indexes against workload and constraint definitions; add indexes through reviewed, versioned migrations rather than applying blanket changes.
- Review the eight unused-index findings before removing anything; low current usage may simply reflect the small demonstration dataset.

### C. Operations and release engineering

- Configure branch protection, pull-request review and required status checks on `main`.
- Add dependency and software-composition analysis alongside existing CodeQL/static checks.
- Define a documented release approval, rollback, secret rotation and vulnerability-remediation process.
- Confirm Auth email confirmation, redirect allow-list, SMTP sender, password policy, rate limits and recovery settings.
- Resolve the leaked-password protection warning by moving to a supported plan and enabling the control, or obtain formal security approval for documented compensating controls.
- Define monitoring and alerting for authentication failures, privileged actions, database errors, Storage failures and service availability.
- Set approved backup frequency, off-project backup destination, recovery point objective (RPO) and recovery time objective (RTO); rehearse restoration of both PostgreSQL data and private Storage objects into an isolated environment.
- Complete low-bandwidth Android, accessibility and realistic load/resilience tests.

### D. Security and assurance

- Conduct an independent penetration test and an OWASP ASVS 5.0.0-based assessment.
- Resolve findings and retain dated evidence.
- Complete separate-account tests for tenant isolation, role boundaries, invitation controls, audit trails and export authorization.
- Review all client-visible files, CDN-loaded libraries, Git history, GitHub collaborators, Supabase keys and Edge Function secrets.

## 4. Institutional and operational approvals before real data

A government or project sponsor must name and approve the service owner, data controller, data steward, records custodian, security contact, access approver and operational support owner.

Before a pilot uses real project information, obtain written approval for:
- The workflow gap and non-duplication assessment against existing Ministry, NLC, SLLAP, OARG and project systems.
- The statutory and administrative boundaries of each workflow and which system remains the source of truth.
- The lawful purpose, data-field inventory, data classification, privacy impact assessment, user notices and access matrix.
- Data residency, hosting provider, contractual terms, support access, encryption and key management.
- Records retention, archive, legal hold, correction, export, deletion and vendor-exit arrangements.
- Incident response, notification, business continuity, service levels, training and support escalation.
- The pilot scope, participating project, user list, duration, acceptance criteria and manual fallback.
- Procurement, licensing, data ownership and transition arrangements.

GitHub Pages and the current Supabase Free project are not approved for confidential government production data. A paid subscription alone would not create institutional approval or satisfy the hosting, privacy, security, recovery and operational requirements.

## 5. Release gates

| Gate | Required evidence | Current status |
|---|---|---|
| A — Safe demonstration | Synthetic data, documented product boundary, frontend validation | Available, subject to synthetic-data-only use |
| B — Controlled technical pilot | Verified privileged MFA, separate role accounts, role/isolation tests, real invitation-mail test, backup restore, approved hosting and signed pilot scope | **Not passed** |
| C — Production | Institution-approved hosting, independent security assessment, privacy/data governance, service operations, monitoring, recovery and formal acceptance | **Not passed** |

A dashboard badge, successful sign-in, successful CI build or database RLS configuration is not evidence that the controlled pilot or production gate has passed.

## 6. Current conclusion

LandDesk has a useful project-level workflow foundation, a meaningful set of database security controls, private evidence buckets, a controlled invitation design and repeatable frontend/security checks. The live database security contract passed.

However, the available evidence does not establish that all role boundaries work in practice, privileged MFA is activated, invitation email is reliable, recovery works, independent security testing has passed or an institution has approved the service and its data processing.

**Keep the release at demonstration / pre-pilot status. Do not enter confidential or operational government records.** Move to a controlled pilot only after all Gate B evidence is completed and signed by the authorised sponsor.

## 7. Platform Control Centre implementation — 6 December 2026

A server-enforced Platform Control Centre was added after the initial audit:

- System-wide Active, Read-only and Frozen modes.
- Workspace suspension/restoration, using the existing `organizations.is_active` state.
- Registered-user suspension/restoration in a private access-control table.
- Restrictive database RLS gates on all 24 pre-existing application tables.
- Server-side write guards on all 24 application tables to cover existing SECURITY DEFINER workflow functions.
- Global access gates on Supabase Storage and additional workspace-state checks for project evidence and legacy application-document paths.
- Private append-only control audit records with actor, scope, before/after state, reason and timestamp.
- A JWT-protected `platform-user-access` Edge Function that applies or clears Supabase Auth bans without exposing the service-role key.
- Mutating control operations require Platform Super Admin status, a verified TOTP factor and AAL2.

The live database contains 27 public tables, all with RLS enabled. The 24 existing application tables have all four restrictive system mode policies and a write-guard trigger. The three new control tables have RLS enabled, no direct client grants and explicit direct-client deny policies. Anonymous function execution is denied for the control RPCs.

A new read-only contract test, `supabase/tests/platform_control_contract.sql`, passed against the live database. A signed-in transaction simulation confirmed that the Platform Super Admin can read the control snapshot while unverified MFA is reported as not ready, and a system-mode mutation is denied without a verified TOTP/AAL2 session.

**Current observed MFA state:** The account's TOTP factors remain `unverified` in the last live Auth database inspection. The Platform Control Centre therefore shows the current status but keeps destructive controls disabled until a factor is verified and the session reaches AAL2.

**Still not tested:** Distinct-user end-to-end attempts for Frozen/Read-only behavior, workspace suspension, personnel suspension, Auth ban/restore, and cross-account Storage isolation. The connected workspace still has only one member. The control implementation has passed database contract checks; this is not an independent penetration test or institutional production approval.
