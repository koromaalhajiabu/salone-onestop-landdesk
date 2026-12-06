# Security and pilot checklist

This checklist is a pre-deployment control document. It does not certify the application or replace a government security assessment.

## Institutional authorization and data governance

- [ ] Obtain written sponsorship and authorization from the responsible Government of Sierra Leone institution.
- [ ] Appoint a service owner, data controller, data steward, system owner and named security contact.
- [ ] Confirm the lawful authority and purpose for every service and each personal-data field.
- [ ] Complete a data map and privacy impact assessment covering collection, access, disclosure, retention, correction, export and deletion.
- [ ] Approve records classifications, retention schedules, archive procedures and legal-hold rules.
- [ ] Obtain written approval from the data owner before importing any existing register or paper file.
- [ ] Agree where data may be hosted, which support personnel may access it, and the country's data-residency requirements.
- [ ] Establish a public privacy notice, accessibility support path and complaints/escalation procedure.

## Technical and security controls

- [ ] Enable multi-factor authentication for all privileged accounts.
- [ ] Restrict Supabase and GitHub administrative access to named maintainers.
- [ ] Review Supabase Security Advisor findings and resolve applicable warnings.
- [ ] Ensure all exposed tables have row-level security enabled and least-privilege grants.
- [ ] Confirm no service-role key, secret API key, database password or provider credential is present in client code or Git history.
- [ ] Confirm Auth Site URL and exact production redirect URLs.
- [x] Client-side password-strength minimum unified at 12 characters across sign-up, recovery and invitation acceptance. **Still open:** Supabase's server-side breached-password control (leaked-password protection) is disabled and must be enabled in the Supabase dashboard — a client-side minimum length does not substitute for it.
- [ ] Define rate limits, account lockout/abuse response and credential-recovery support.
- [ ] Complete independent application security testing against the selected OWASP ASVS baseline.
- [ ] Verify audit retention, log access, timestamp handling and protection against unauthorized modification.
- [ ] Define encryption, backup frequency, restoration objectives, recovery-point objective (RPO), recovery-time objective (RTO) and run a restore drill.
- [ ] For the current Free plan, schedule manual database exports and separate Storage object exports to an approved off-site destination; do not assume automated backups or PITR.
- [x] Automated static-analysis scanning (CodeQL, `security-and-quality` query pack) runs on every push/PR to `main` and weekly. **Still open:** a dependency/SCA scanner (e.g. GitHub Dependabot alerts, or `npm audit` equivalent) and a documented change/deployment approval procedure; this app currently has no `package.json`/lockfile, since its only runtime dependency (`@supabase/supabase-js`) loads from a CDN rather than a committed dependency tree — see `SECURITY.md` for the vulnerability-disclosure process this adds.
- [ ] Perform load and resilience testing using realistic expected public-service demand.
- [x] A private security-vulnerability disclosure process is documented (`SECURITY.md`) and repository licensing terms are documented (`LICENSE`).
- [x] A Content-Security-Policy with no `unsafe-inline` exception is enforced on the main application page (`index.html`), with inline scripts, inline event handlers and inline styles eliminated from the app shell. **Still open:** `frame-ancestors`/`X-Frame-Options` cannot be set via `<meta>` or by GitHub Pages; enforcing it requires a hosting layer that can add response headers.

## Notification tests

- [ ] A newly submitted case creates an in-app notification for its applicant.
- [ ] A case status change creates a notification for the applicant.
- [ ] A document upload alerts authorised workspace staff other than the uploader.
- [ ] A document verification or rejection alerts the applicant.
- [ ] Users can read and mark only their own notifications as read.
- [ ] Email notifications remain disabled until the institution approves a sender and recipient policy and the provider secret is stored server-side.

## Supporting-document security tests

- [ ] Confirm the `land-service-documents` bucket is private and limited to PDF, JPEG and PNG files up to 10 MB.
- [ ] Confirm unauthenticated users cannot list, upload, download or generate signed links for private objects.
- [ ] Confirm an applicant can only read files attached to their own application.
- [ ] Confirm staff access is limited to cases in their authorised workspace.
- [ ] Confirm an Auditor cannot upload, verify or reject documents.
- [ ] Confirm an upload creates metadata only for a case the uploader may access.
- [ ] Confirm verification and rejection actions are recorded in the case audit history.
- [ ] Confirm rejection requires a reason and the review identity and timestamp are retained.
- [ ] Confirm signed URLs expire and are not copied into public case pages or reports.
- [ ] Reconcile orphaned Storage objects and test document restoration from backup.
- [ ] Confirm that reviewer controls are scoped to the case's own workspace, including users who hold roles in more than one workspace.
- [ ] Confirm the approved retention schedule covers both metadata and stored files.

## Accessibility and usability

- [ ] Conduct an independent WCAG 2.2 AA accessibility assessment.
- [ ] Test keyboard-only navigation, visible focus, labels, validation and error announcements.
- [ ] Test screen-reader behavior and enlarged text/zoom.
- [ ] Test on low-cost Android devices, narrow screens and slow connections.
- [ ] Confirm that users can understand service steps and status labels without relying only on colour.
- [ ] Validate all language translations with fluent reviewers before publishing them.

## Integration and public-sector readiness

- [ ] Do not connect NCRA/NIN, statutory registers, GIS data, mobile money, SMS or USSD without written agreements and approved technical specifications.
- [ ] Use documented, versioned APIs and secure server-side integrations for any future external connection.
- [ ] Complete data-sharing agreements and end-to-end tests with each participating institution.
- [ ] Do not accept statutory fees or represent a payment as official until the responsible authority and payment provider approve the arrangement.
- [ ] Define service hours, support ownership, incident severity levels, response times and escalation.
- [ ] Train users and publish role-specific operating procedures before go-live.
- [ ] Obtain formal sign-off from the institutional service owner before real public records are entered.

## Required role and security tests

1. Citizen A creates an account and submits a request.
2. Citizen A can read that request and its event history.
3. Citizen B cannot read Citizen A's request or event history.
4. Citizen B cannot update the status of Citizen A's request.
5. A user without organization membership cannot read organization case files or perform officer actions.
6. An Officer can read and update only cases within the officer's authorized workspace.
7. A Reviewer can update authorized review workflows.
8. An Auditor can read permitted records and events but cannot update cases.
9. A citizen cannot insert an application event directly or delete a case.
10. An inactive service cannot be used to submit a new case.
11. An unauthenticated visitor cannot read private requests, profiles, platform roles or audit records.
12. A non-platform user cannot call Platform Super Admin functions or read the Platform Super Admin audit trail.
13. A Platform Super Admin can see aggregate workspace metrics and member rosters but is not granted unrestricted customer case access by that role alone.
14. A Platform Super Admin can assign only existing, email-verified accounts to approved workspace roles.
15. The role-assignment function prevents demoting the final Owner of a workspace.
16. Every successful platform role change creates an auditable event.

## Pilot acceptance measures

Record a baseline before the pilot, then compare after an agreed evaluation period:
- median time to retrieve a service-request record;
- percentage of submissions with missing supporting information;
- average time in each workflow status;
- number of overdue or unassigned requests;
- duplicate records and reference corrections;
- staff time spent preparing routine reports;
- repeat visits solely to ask for a request status.

Do not publish claimed improvements until verified pilot measurements support them.
