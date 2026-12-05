# LandDesk Production Readiness and Controlled Pilot Release Plan

**Review date:** 5 December 2026  
**Product owner/developer:** Koroma Leone Tech  
**Current release classification:** Demonstration / pre-pilot prototype  
**Release decision:** **NO-GO for confidential or operational government records**

This register translates the current technical state into verifiable release gates. A checkbox may be marked complete only when dated evidence exists and an authorised reviewer has accepted it. A dashboard status, configuration screenshot or successful frontend build is not, by itself, proof of production readiness.

## 1. Current verified baseline

The following items were checked against the connected repository or Supabase project on the review date:

| Control | Observed state | Release interpretation |
|---|---|---|
| Frontend validation | Latest login-fix commit validation completed successfully | Static validation only |
| Project data tables | Nine project-operation tables have RLS enabled; no direct anonymous SELECT privilege; authenticated read access retained | Policy semantics still require separate-account tests |
| Evidence/document Storage | Both configured buckets are private; project-evidence access uses a project-scoped Storage policy helper; authenticated direct evidence metadata DELETE is revoked | Separate-account object access, signed-link expiry and restore still require tests |
| MFA-status RPC | SECURITY INVOKER; anonymous execution revoked; authenticated execution granted | Does not prove every privileged account has enrolled MFA |
| Privileged MFA | Owner account was previously observed without a verified TOTP factor | Open production blocker |
| Leaked-password protection | Supabase Security Advisor reports disabled | Open security warning; current Free plan may not support this control |
| Project-role coverage | One Owner membership was recorded; separate project-role accounts were unavailable | Not tested |
| Cross-project isolation | RLS is enabled, but distinct-account direct-ID tests are outstanding | Not tested |
| Backup and recovery | Manual runbook exists; no accepted isolated restore evidence recorded | Not tested |
| Database security contract | Read-only SQL contract checks passed on 5 Dec 2026 for RLS baseline, anon SELECT denial, append-only activity, private buckets and MFA RPC mode | Configuration contract only; not a penetration test |\n| Independent security review | No independent assessment evidence recorded | Not tested |
| Institutional authorisation | No signed service-owner, data-controller or pilot approval recorded | Not approved |
| Hosting | GitHub Pages + Supabase Free | Prototype only; not approved for confidential production data |

## 2. Release stages

### Stage A — Safe demonstration (current)

Permitted:
- Synthetic or fictional demonstration data only.
- Public Ministry demonstration page.
- Developer testing with non-sensitive accounts.
- Demonstration of project work, consultation follow-ups, commitment tracking and evidence metadata.

Not permitted:
- Real affected-person or household identity data.
- National Identification Number, bank details, private complaint narratives or sensitive land records.
- Real valuations, compensation calculations or payment records.
- Confidential documents from a ministry, project proponent or affected community.
- Claims that the Government has adopted, certified or commissioned LandDesk.

### Stage B — Controlled technical pilot (must be approved first)

Required before any real project information is entered:
1. Written pilot sponsor approval and named operational owner.
2. Named data controller, lawful purpose, data classification and approved data-field register.
3. Approved pilot scope, participating project, duration, user list and support contacts.
4. Approved hosting and data-residency decision, including the hosting provider's contractual terms.
5. Separate named accounts for every pilot role; no shared credentials.
6. Verified privileged MFA and tested account-recovery procedure.
7. Completed RLS, cross-project, direct-object-ID and Storage signed-link tests.
8. Tested backup and restore for both PostgreSQL data and Storage binaries.
9. Incident response, escalation, retention, deletion and audit-review procedures.
10. Training, accessibility, user support and an agreed exit/export plan.

Use synthetic records until the data controller signs off on the precise fields and purpose. If approval excludes personal data, the pilot must remain strictly non-personal.

### Stage C — Production service

Production requires a separate release decision. It is not achieved by moving the current prototype to a paid plan.

Required:
- Institution-approved hosting, managed database, network perimeter and operational ownership.
- Contracted service levels, support coverage, maintenance windows and escalation.
- Automated encrypted backups in an institution-approved off-project location.
- Documented RPO and RTO approved by the service owner; successful restore rehearsals against those targets.
- Monitoring for availability, authentication failures, privileged actions, database/storage errors and unusual access.
- Security patching, dependency review, vulnerability management and independent penetration testing.
- MFA for all privileged accounts, least privilege, joiner/mover/leaver controls and periodic access recertification.
- Approved retention schedule, legal hold, deletion, records export and audit-log preservation.
- Signed data-sharing/integration agreements before connecting any external government system.
- Formal acceptance by the service owner and procurement/contracting route where required.

## 3. Mandatory security acceptance tests

All tests must use fictional data and distinct test accounts. The read-only baseline contract is stored at supabase/tests/landdesk_security_contract.sql; it was executed successfully on 5 December 2026. It does not simulate separate JWT identities or prove cross-project isolation. Record the tester, date, build/commit, account role, steps, expected result, observed result and non-sensitive evidence reference.

| Test | Pass condition |
|---|---|
| Unauthenticated access | No protected project data or Storage object can be read |
| Project A vs Project B | A member of Project A cannot list, read, update or delete Project B records by changing IDs or API requests |
| Role permissions | Each role can perform only its approved actions; Auditor is read-only |
| Membership administration | Only authorised workspace administrators can invite, change or remove project members |
| Evidence object isolation | Guessing or substituting a Storage path/object ID does not expose another project's file |
| Signed-link expiry | Expired or revoked access links cannot retrieve the object |
| Privileged MFA | Privileged actions fail without the required verified AAL2 session |
| Account lifecycle | Disabled, removed or role-changed accounts lose access within the approved revocation window |
| Audit trail | Sensitive create/update/assignment/access-administration actions have actor and timestamp evidence; ordinary users cannot alter audit history |
| Input validation | Oversized, malformed and unexpected values are rejected server-side |
| Export control | CSV/JSON/print exports contain only records the current user is authorised to view |
| Recovery | Database and Storage objects restore to an isolated environment and reconcile against the backup manifest |

A failed or blocked test is not a pass. Do not record a test as passed based only on the interface showing a hidden button.

## 4. Data protection and product boundaries

LandDesk is a project-level coordination and assurance tool. It is not a land registry, title service, cadastral authority, statutory grievance mechanism or compensation approval system.

Until a data controller approves a detailed data-protection assessment, keep the system limited to:
- Project and implementation-unit metadata.
- General locality and project-site references.
- Project-generated affected-asset reference codes without names or household identifiers.
- Assigned tasks, milestones, due dates and status.
- Consultation event metadata and aggregate attendance/follow-up.
- Commitment references and evidence metadata.
- External authority referral references and status.

Do not add a household census, owner identity, NIN, bank details, legal entitlement determination, valuation amount, compensation payment, grievance narrative or precise sensitive land location without a separately approved purpose, minimisation assessment, access design and retention schedule.

## 5. Operational ownership decisions

Before Stage B, the sponsor must name:
- Service owner accountable for the business process.
- Data controller and records owner.
- Platform administrator(s) and access approver(s).
- Project managers responsible for project membership and data quality.
- Security/incident contact and escalation deputy.
- Backup custodian and independent restore verifier.
- Support contact and change approver.

Koroma Leone Tech may remain the software maintainer under an agreed support arrangement. Developer ownership must not silently confer authority to access, disclose or decide on institutional records.

## 6. Pilot success measures

Set baselines during discovery; do not present proposed targets as achieved outcomes.

Measure:
- Percentage of actions with an accountable owner and due date.
- Overdue actions and commitments by project/workstream.
- Time required to locate an approved evidence reference.
- Time required to prepare a project follow-up report.
- Consultation follow-ups completed by agreed due date.
- Evidence records returned successfully during audit sampling.
- Access-control test pass rate and unresolved security findings.
- User task completion and support incidents.

A pilot should be continued, changed or stopped based on sponsor-approved thresholds and documented user feedback.

## 7. Release authority

The developer may certify that a code change passed a named automated test. The developer cannot self-certify statutory authority, lawful processing, institutional acceptance, hosting approval or project outcomes on behalf of the Government or project sponsor.

**Current release decision remains NO-GO for real confidential records.** The next release decision can move to a controlled pilot only after Stage B evidence is complete and the authorised sponsor signs the pilot acceptance record.
