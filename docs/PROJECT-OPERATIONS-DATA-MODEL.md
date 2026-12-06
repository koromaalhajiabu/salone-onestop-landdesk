# Proposed project-operations data model

**Status:** Mixed implementation/design record. The ten project-operation entities listed below under the implemented foundation exist in the dedicated Supabase database as of 6 December 2026. Privacy-sensitive entities later in this document remain design proposals only.

## Design objective

Make each record belong to an identified project and an authorised project team. Preserve references to official land records and grievance systems rather than copying their authoritative data. Separate project operations from statutory land decisions.

The first pilot should use synthetic data and avoid storing directly identifiable affected-person or household details.

## Implemented in the first release

| Table | Implemented purpose | Current constraints |
|---|---|---|
| projects | Project identity, code, sector, proponent, implementation unit, district/community names, dates and status | Organisation-scoped; creation through an Owner/Admin-guarded function |
| project_members | Project membership and roles | Only existing organisation members can be added through the app |
| project_work_items | Project action, workstream, title, description, priority, assignee, due date, external reference and status | Assignee must be a member of that project |
| consultation_events | Event type, date, community, languages, topic, group-level summary, aggregate attendance and follow-up | No attendee names, identities or individual grievance narratives |
| resettlement_commitments | RAP/LRP commitment, responsible party, milestone, date, status and external approval/evidence references | Tracking only; no legal entitlement calculation or plan approval |
| project_evidence | Private project/work-item/consultation/commitment/site/asset evidence metadata and Storage references | PDF/JPEG/PNG, 10 MB maximum, private bucket and expiring signed access; client roles cannot delete evidence metadata or Storage objects; corrections are superseding uploads |
| project_activity | Trigger-generated project, team, work item, consultation, commitment, site, asset-reference and evidence activity | Read-only to ordinary authenticated users |
| project_sites | Project work-area register with administrative locality and external site/map references | No cadastral geometry, title boundary or precise coordinate record |
| affected_asset_refs | Project-generated asset reference, category, impact type, locality, external survey/valuation/land-record references and evidence status | No owner/household identity, asset values, compensation amounts or legal verification decision |
| project_institutional_responsibilities | Project-scoped coordination area, institution/unit, supporting institutions, project coordination owner, internal target date, external mandate reference and coordination status | Coordination tracker only; institution names and mandates must come from approved project records. “Confirmed” is not statutory delegation, Government endorsement or proof of institutional acceptance |

Project roles: Project Manager, Resettlement Lead, Social Safeguards Officer, Community Liaison, Document Controller and Auditor. Organisation Owners/Admins can create projects and administer project membership. The project creator is automatically added as Project Manager.

## Implemented assurance dashboard and readiness review

A read-only reporting layer is now implemented in the frontend using only records returned to the authenticated user for the selected project. It does not create a new database table, store a separate readiness decision or aggregate across projects that the account cannot open.

The dashboard calculates:
- open and overdue work items;
- open and overdue RAP/LRP commitments;
- work items missing an assignee or due date;
- commitments missing a responsible party or due date;
- completed commitments without a supporting evidence reference or linked evidence file;
- consultation events flagged for follow-up;
- affected-asset references needing evidence follow-up;
- asset references marked as referred to an authority;
- evidence file count and work/commitment completion ratios.

The Internal Project Readiness Review checks project profile fields, team coverage, work-item accountability, site references, asset-reference follow-up, consultation follow-up, RAP/LRP accountability, completion evidence and activity history. Outcomes are operational labels only: Attention required, Review recommended, No recorded exceptions or Insufficient records. No outcome is a statutory approval, legal determination, title check, valuation decision or project clearance.

Authorised project members can export the current selected-project snapshot to CSV or JSON and open a printable report. Exports omit Storage object paths and signed URLs. Activity history is limited to the 100 most recent entries loaded by the existing workspace query, and report users must confirm source records before relying on a snapshot.

The shared role capability matrix is covered by deterministic unit tests. Manual role acceptance scenarios are available in the Pilot Acceptance & Testing Centre; these require separate authenticated accounts and recorded tester evidence. They are not automatically marked as passed.

The Institutional Responsibility Matrix is project-scoped and maintained by Project Managers, Resettlement Leads and Social Safeguards Officers. It records the institution/unit named in an approved plan, terms of reference or written coordination record, plus a project coordination owner and internal target date. It does not decide which institution has statutory jurisdiction, create or delegate a mandate, or establish that an institution has accepted responsibility. The project team must confirm each entry against its issuing source.

The Project Delivery Portfolio is a cross-project operational summary built from the project rows visible to the signed-in account. Its RLS-constrained counts cover open/overdue work items and commitments, consultation follow-ups and institutional coordination follow-ups. It is not Government-wide reporting, independent performance verification or a statutory performance assessment.

## Proposed entities still to design/build

| Entity | Purpose | Key controls |
|---|---|---|
| project_sites | Project site/area description and location references | Administrative place names and approved external map references only; not an authoritative cadastral layer |
| affected_party_refs | Pseudonymous project-specific person/household references | Do not store NIN, biometrics, bank details or unnecessary sensitive traits; identifiable lookup, if ever approved, is separately protected |
| entitlement_status_refs | External valuation/entitlement/approval references and progress status | Status-only tracking; no automated legal entitlement calculation or payment initiation |
| grievance_referrals | External grievance reference, receiving mechanism, date referred and follow-up status | Complaint narrative and statutory case file remain in the approved grievance mechanism |

## Recommended next release

1. Add project monitoring reports and export templates validated with a real project team.
2. Add approved project grievance referral references without copying complaint narratives.
3. Evaluate offline field capture and conflict-safe synchronisation using synthetic records.
4. Consider privacy-minimised pseudonymous affected-party references only after a data controller approves the lawful purpose, access model and retention schedule.
5. Consider GIS/map integrations only through authorised data sources and clear non-authoritative display labels.

Do not add a detailed affected-party identity register, household census, compensation amounts, payment execution or grievance narrative store until the relevant authority confirms the legal basis, data owner, access model, retention and referral process.

## Access model

- **Platform maintainer:** platform configuration and technical support; no default access to project evidence or affected-person data.
- **Organisation owner/administrator:** creates projects, adds or removes existing organisation members from project teams, and manages the organisation workspace.
- **Project manager:** is assigned automatically to the project creator and manages project work items, consultations, commitments and reporting within that project.
- **Resettlement lead:** manages approved RAP/LRP tasks, impact-reference workflow and completion evidence.
- **Social safeguards officer:** manages consultation records, disclosure evidence, safeguards actions and follow-ups.
- **Community liaison:** records approved consultation activities and action follow-ups, with limited access to personal records.
- **Document controller:** manages evidence metadata and controlled uploads within assigned projects.
- **Auditor:** read-only access to authorised project records and audit history.

A person who recommends an action should not approve that same action where separation of duties is required by the project or applicable rules. All permissions must be enforced in database policies, not only hidden or disabled interface controls.

## Data protection and safety controls

1. Use a project-specific pseudonymous reference for affected people and households.
2. Do not collect NINs, biometric data, bank details, medical information or detailed vulnerability profiles in the first release.
3. Store aggregate participation counts where possible instead of identifiable attendance lists.
4. Keep grievance narratives and official case files in the approved grievance system; LandDesk stores the referral key and follow-up state.
5. Keep compensation and valuation values out of scope until legal and financial controls are agreed. Initially store external references and statuses only.
6. Restrict evidence to project members with a specific role; use private object storage and expiring access links.
7. Define lawful purpose, data controller, retention, correction, deletion, disclosure and breach processes before real data is entered.
8. Apply row-level security on every project-scoped table and test cross-project access with separate accounts.
9. Keep the platform-maintainer role separate from customer project memberships and project-data permissions.
10. Use encryption, backup, restore tests, audit monitoring and independent security review before production use.

## Integration boundaries

LandDesk should reference the official record number or secure link provided by an authorised institution. It should not copy or become the master record for:

- land titles and ownership records;
- cadastral and survey datasets;
- statutory valuation determinations;
- official planning/building permits;
- NLC/MoPED statutory decisions;
- official or project grievance records.

Integrations must use written data-sharing authority, documented APIs and least-privilege service accounts. Where no approved API exists, a controlled export/import process with a reconciliation log is preferable to scraping or unauthorised database access.

## Migration principle

Do not convert the current generic applications table into a resettlement database by merely renaming its columns. The nine project-operations tables were added as a separate schema and verified with synthetic transactions that were rolled back. Continue to build additional project entities additively, test RLS and cross-project separation, and migrate only approved test data. Existing generic records remain separate and must not be silently reclassified as real resettlement cases.

## Acceptance tests before pilot

- A member of Project A cannot read any Project B record by list, direct ID or document URL.
- A Community Liaison cannot read restricted compensation or personal data unless the role has an approved purpose.
- A Document Controller cannot alter a project decision or change a commitment's statutory outcome.
- An Auditor cannot create, edit or assign operational delivery records. An Auditor may submit immutable independent monitoring findings and review corrective-action closure, but cannot create or update the project team’s corrective-action response.
- An ordinary project manager cannot change legal ownership, title, valuation or statutory approval status.
- Every work-item assignment, status transition, evidence upload/review and commitment update creates a traceable audit event.
- External grievance and land-record references remain references; LandDesk does not become the legal source of truth.
- A project can export its authorised operational records without exporting another project's information.



## Added 6 December 2026 — Project risk and issue register

The `project_risks` table and Project Operations tab provide project-scoped tracking for land-access, schedule, environmental/social, consultation, resettlement, institutional, financial, legal-referral and security risks. Records include severity, description, mitigation action, optional project-member owner, target date, status, residual rating and external reference. The table has row-level security, project-role write restrictions, platform-wide control gates and activity-history triggers. This is an operational risk register; it does not make legal findings, resolve grievances or replace statutory escalation routes.


## Added 6 December 2026 — Compensation and financial progress monitoring

The `project_compensation_tracking` register records project-level aggregate financial and delivery progress against authorised RAP/LRP or other project references. It supports currency-specific approved aggregate amounts, reported aggregate paid amounts, aggregate case counts, funding status, delivery status, responsible party, external payment-batch references, reconciliation references and evidence references. Database checks prevent reported aggregate amounts or completed case counts from exceeding their recorded approved totals. Project-team write permissions, platform mode gates, workspace scoping and activity-history triggers apply.

**Data boundary:** this register must not contain beneficiary names, national identity numbers, household-level details, individual entitlements, individual compensation amounts, bank details or personal payment instructions. Figures are reported aggregate indicators and are not independently verified payment confirmations. LandDesk does not approve compensation, determine legal entitlements, instruct payment providers or replace official financial systems and statutory processes.


## Added 6 December 2026 — Independent monitoring, verification and compliance evidence centre

The `project_monitoring_findings` register captures independent reviewer findings with a review type, category, severity, evidence assessment, methodology, source/evidence references and review date. Findings are insert-only after submission; the reviewer cannot edit or delete a submitted finding. A project member assigned the Auditor (read-only) role may submit these review records while remaining read-only for operational delivery records.

The `project_corrective_actions` register links each response to a finding. Project Managers, Resettlement Leads and Social Safeguards Officers may create and update action responses, evidence references and target dates. The action must be submitted as `awaiting_review` before the independent Auditor can record `accepted_closed` or `returned_for_action`. Project-team roles cannot set those independent review outcomes. Both tables have project-scoped RLS, restrictive platform/workspace gates and activity-history triggers.

**Verification boundary:** an evidence assessment records what the reviewer concluded against the cited references and method; it does not guarantee authenticity, prove legal compliance, determine ownership or entitlement, approve a RAP/LRP or replace statutory monitoring, inspection, grievance or enforcement processes. Keep personal and beneficiary information out of findings and action notes.


## Added 6 December 2026 — Project Assurance Scorecard

The project Assurance Dashboard now includes a rule-based scorecard spanning project profile/team coverage, work and commitment accountability, project risk records, aggregate compensation progress, independent monitoring findings, corrective actions and evidence availability. The scorecard presents an overall operational status of **Not Ready**, **Needs Attention** or **Ready for Review**, together with the underlying category statuses and coverage gaps. A CSV export provides a dated snapshot.

The screening rules deliberately treat missing risk, monitoring or compensation information as **Not assessed**, not as proof that the relevant exposure is absent. Open high/critical risks, unresolved major/critical monitoring findings, overdue corrective actions and existing readiness exceptions prevent a “Ready for Review” outcome. The scorecard does not assign a numerical compliance percentage and does not make a statutory, legal, compensation, land-rights or Government approval decision. “Ready for Review” means only that the currently recorded operational checks show no flagged exception; it is not project clearance. All outputs remain limited to the records visible to the signed-in user and should be checked against source records.
