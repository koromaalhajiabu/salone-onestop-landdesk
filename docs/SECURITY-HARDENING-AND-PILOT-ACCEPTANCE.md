# LandDesk security hardening and pilot acceptance record

**Updated:** 5 December 2026  
**Environment:** Supabase project `pytfjomehpdmryetxtlo`; GitHub Pages demonstration environment  
**Status:** Initial database hardening applied; production acceptance remains incomplete.

## 1. Changes applied

### MFA-status RPC hardening

The exposed `public.landdesk_mfa_status()` function was changed from `SECURITY DEFINER` to `SECURITY INVOKER`. It retains an explicit authenticated-user check, an empty search path, and calls the existing narrowly scoped private helper functions to calculate the signed-in user's privilege and verified-TOTP status.

Execution is revoked from `PUBLIC` and `anon`, and granted to `authenticated` only.

The function was tested in a transaction while assuming the `authenticated` database role and setting the test Owner user's JWT subject. It returned the expected shape:
- `is_privileged: true`
- `has_verified_totp: false`
- `database_enforcement: false`

The transaction was rolled back. No project or user data was changed by this verification.

The database catalog confirms:
- `SECURITY DEFINER = false`
- `anon` cannot execute the RPC
- `authenticated` can execute the RPC

The Supabase security scan no longer reports the exposed SECURITY DEFINER function.

## 2. Remaining security warning

### Leaked-password protection

Supabase's current documentation states that leaked-password protection is available on the Pro plan and above. This LandDesk project is currently operated on the Free plan, so this setting cannot be enabled through the current project tier. Do not claim it is enabled.

Before production, the project owner must either:
1. Upgrade the Supabase project to a plan that supports leaked-password protection and enable it in Authentication settings; or
2. Obtain formal security approval for an alternative password screening control, documenting the residual risk.

Official guidance: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

## 3. MFA account action required

The tested privileged Owner account is recognised as privileged but has no verified TOTP factor at the time of the database test. Consequently, the RPC correctly reported `database_enforcement: false`.

Before production:
- The Owner must enrol and verify an authenticator-app TOTP factor.
- Every privileged Owner/Admin and platform administrator must complete MFA enrolment.
- Test both permitted and denied privileged operations after enrolment.
- Retain recovery procedures that do not weaken MFA enforcement.

Do not treat the MFA test as passed until a verified factor is present and access tests confirm the intended enforcement.

## 4. Role acceptance testing

The application currently includes 18 manual acceptance scenarios. The connected organisation currently has one membership (Owner); no separate project-role accounts were available during this work.

Therefore the following remain **NOT TESTED** with distinct authenticated accounts:
- Project Manager
- Resettlement Lead
- Social Safeguards Officer
- Community Liaison
- Document Controller
- Project Auditor
- Cross-project isolation between separate project memberships

Use separate accounts and synthetic projects only. Record observed evidence in the in-app Pilot Acceptance & Testing Centre. Never mark a scenario passed based solely on UI visibility or automated static checks.

## 5. Backup and recovery acceptance

The demonstration environment is not yet production-approved. Before production, the organisation must select a supported backup and retention arrangement, document recovery-point and recovery-time objectives, and conduct a restore test into a separate non-production environment.

A backup that has not been restored and verified is not an accepted recovery control. Do not use live confidential records in recovery drills unless specifically authorised.


## 5.1 Database perimeter snapshot

A read-only database inspection after the hardening migration found:
- No remaining SECURITY DEFINER functions in the exposed `public` schema.
- Row-level security enabled on all nine project-operations tables: projects, project_members, project_work_items, consultation_events, resettlement_commitments, project_evidence, project_activity, project_sites and affected_asset_refs.
- The two configured Storage buckets (`land-service-documents` and `landdesk-project-evidence`) are private, with a 10 MB file limit and PDF/JPEG/PNG MIME restrictions.
- The organisation currently has one membership, with the Owner role.

This is a configuration snapshot, not a complete penetration test. RLS being enabled does not by itself prove every policy behaves correctly; distinct-account and direct-ID tests remain required. Storage privacy likewise does not replace testing object-level policy boundaries and signed-link expiry.

## 6. Production gate checklist

- [x] Exposed MFA-status RPC no longer runs as SECURITY DEFINER.
- [x] Anonymous execution of MFA-status RPC denied.
- [x] Authenticated execution of MFA-status RPC verified.
- [x] Supabase security scan no longer reports the exposed SECURITY DEFINER RPC.
- [ ] Leaked-password protection enabled (requires eligible plan).
- [ ] Privileged Owner/Admin TOTP enrolment verified.
- [ ] Distinct project-role account tests completed.
- [ ] Cross-project and private Storage access tests completed.
- [ ] Backup restore test completed.
- [ ] Independent security assessment completed.
- [ ] Government data classification, retention, hosting and incident-response approvals obtained.
- [ ] Institutional sponsor and controlled pilot approval obtained.

## 7. Scope boundary

This record documents technical work on the LandDesk demonstration project. It is not a penetration-test certificate, statutory approval, government acceptance, or production-readiness certification.


## 5.2 Least-privilege evidence metadata update — 5 December 2026

A further database hardening migration was applied:
- Revoked direct DELETE privilege on public.project_evidence from the authenticated role.
- Existing authenticated project-scoped read and insert permissions remain unchanged.
- Existing Storage upload/read policies remain unchanged.
- Project-member removal is not affected.

Reason: the application has no authenticated evidence-deletion workflow, and the table has no authenticated DELETE policy. The explicit revoke provides an additional least-privilege boundary instead of relying only on RLS denial.

Migration: 20261205190341_landdesk_evidence_metadata_append_only.sql

A read-only database contract test was added at supabase/tests/landdesk_security_contract.sql and executed against the connected project. It returned PASS for:
- RLS enabled on all nine project-operation tables.
- No direct anonymous SELECT privilege on those tables.
- Authenticated SELECT privilege retained.
- Authenticated direct DELETE denied on project evidence.
- Authenticated direct INSERT/UPDATE/DELETE denied on project activity.
- Both LandDesk document buckets present and private.
- Public MFA-status RPC remains SECURITY INVOKER.
- Activity-history trigger and project Storage authorization helper remain SECURITY DEFINER with an empty search_path.
- Activity-history triggers are present on all eight project-operation source tables.
- Project evidence Storage SELECT and INSERT policies are present.

This is a database configuration contract check. It does not replace tests using separate signed-in accounts, cross-project direct-ID attempts, Storage object access, signed-link expiry or a penetration test.


## 5.3 Controlled personnel invitations — 5 December 2026

Added a controlled invitation workflow for workspace membership:
- Only the active Platform Super Admin can create, list or revoke invitations.
- Invitations are scoped to one workspace and one email address.
- Tokens are generated from cryptographically secure random bytes; only SHA-256 hashes are stored.
- Invitations expire after seven days and can be accepted once.
- Acceptance requires an authenticated account whose verified email matches the invitation.
- Acceptance creates or updates the workspace membership and records the event in the platform audit trail.
- Invitation records are not directly readable or writable through the Data API; RLS is enabled and table privileges are revoked.
- Project membership remains a separate step controlled by workspace Owners/Administrators.

The Platform Control page now includes an invitation centre, pending/accepted/revoked/expired status and revocation. It now calls a JWT-protected Supabase Edge Function. The function verifies the signed-in caller, relies on the Platform Super Admin-checked database RPC, and uses the server-only Supabase Auth admin API to submit an invitation email with the secure invitation URL as its redirect. The service-role key remains server-side and is not exposed to the browser. If Auth email delivery is unavailable or the address already has an account, the function returns the invitation URL for private manual delivery; the UI reports this fallback rather than claiming an email was sent. Actual delivery still depends on the project's Auth email/SMTP configuration and must be verified with a real recipient. New staff must confirm the invited email and complete sign-in before membership is granted.

Database configuration checks confirmed the invitation table, RLS, RPCs and grants exist; anonymous direct table access and anonymous invitation acceptance are denied. GitHub frontend validation completed successfully for the invitation UI and application commits.

This is a controlled onboarding improvement, not institutional approval. Ministry user lists, approved role mappings, official email delivery, project-specific assignments, two-account access tests and security review are still required.


### First-access password setup

New Auth invitees are redirected back to LandDesk with a one-time invitation reference and a first-access password setup step. The invitation is accepted only for the signed-in account whose email is confirmed and matches the invitation. The user sets a password before the workspace data is loaded. If the Auth email cannot be submitted or the email already belongs to an account, the administrator receives a fallback invitation URL; existing users sign in, while new users can register and confirm the invited address before accepting. This flow still requires a real recipient test and verification that the project's Auth redirect allow-list and email delivery configuration are correct.
