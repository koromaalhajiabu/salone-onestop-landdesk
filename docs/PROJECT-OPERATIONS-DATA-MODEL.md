# Proposed project-operations data model

**Status:** Mixed implementation/design record. The seven entities listed below under the implemented foundation exist in the dedicated Supabase database as of 5 December 2026. Later privacy-sensitive entities remain design proposals only.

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
| project_evidence | Private project/work-item/consultation/commitment file metadata and Storage references | PDF/JPEG/PNG, 10 MB maximum, private bucket and expiring signed access |
| project_activity | Trigger-generated project, team, work item, consultation, commitment and evidence activity | Read-only to ordinary authenticated users |

Project roles: Project Manager, Resettlement Lead, Social Safeguards Officer, Community Liaison, Document Controller and Auditor. Organisation Owners/Admins can create projects and administer project membership. The project creator is automatically added as Project Manager.

## Proposed entities still to design/build

| Entity | Purpose | Key controls |
|---|---|---|
| project_sites (not implemented) | Project site/area description and location references | Administrative place names and approved external map references only; not an authoritative cadastral layer |
| project_members | Project-level users and roles | Least privilege; organisation membership alone does not automatically grant every project |
| project_work_items | Assigned project action, workstream, owner, due date, dependency, status and outcome | Every item must reference one project; assignment and status changes audited |
| project_sites | Project site/area description and location references | Administrative place names and approved external map references only; not an authoritative cadastral layer |
| consultation_events | Meeting/disclosure event, date, location, languages, disclosed materials, aggregate participation and follow-up actions | Do not publish attendee lists; restrict any attendance evidence; retain only approved records |
| resettlement_commitments | RAP/LRP commitment, milestone, responsible party, target date, status and evidence reference | Configurable to approved project plan; no unapproved statutory checklist hardcoding |
| affected_party_refs | Pseudonymous project-specific person/household references | Do not store NIN, biometrics, bank details or unnecessary sensitive traits; identifiable lookup, if ever approved, is separately protected |
| affected_asset_refs | Asset/impact reference, category, location reference, evidence and verification status | Use approved external survey/valuation references; do not create legal parcel or valuation determinations |
| entitlement_status_refs | External valuation/entitlement/approval references and progress status | Status-only tracking; no automated legal entitlement calculation or payment initiation |
| grievance_referrals | External grievance reference, receiving mechanism, date referred and follow-up status | Complaint narrative and statutory case file remain in the approved grievance mechanism |
| project_evidence | Private files or links attached to a project/work item/commitment | Private storage, file validation, short-lived access, retention policy and audit |
| project_audit_events | Actor, action, record, timestamp, before/after status and reason | Append-only to ordinary users; retained under approved schedule |

## Recommended next release

1. Add project-site records and approved non-authoritative location references.
2. Add a privacy-minimised affected-party reference register only after lawful purpose and data access are approved.
3. Add affected-asset/impact reference records linked to external survey and valuation references.
4. Add approved project grievance referral references without copying complaint narratives.
5. Add structured monitoring and project report exports based on pilot-validated templates.

Do not add a detailed affected-party identity register, household census, compensation amounts, payment execution or grievance narrative store until the relevant authority confirms the legal basis, data owner, access model, retention and referral process.

## Access model

- **Platform maintainer:** platform configuration and technical support; no default access to project evidence or affected-person data.
- **Organisation owner:** administers the organisation workspace and invites project managers.
- **Project manager:** creates projects and manages project membership, work packages and reporting.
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

Do not convert the current generic applications table into a resettlement database by merely renaming its columns. The seven first-phase project tables were added as a separate schema and verified with a synthetic transaction that was rolled back. Continue to build additional project entities additively, test RLS and cross-project separation, and migrate only approved test data. Existing generic records remain separate and must not be silently reclassified as real resettlement cases.

## Acceptance tests before pilot

- A member of Project A cannot read any Project B record by list, direct ID or document URL.
- A Community Liaison cannot read restricted compensation or personal data unless the role has an approved purpose.
- A Document Controller cannot alter a project decision or change a commitment's statutory outcome.
- An Auditor cannot create, edit, assign or approve operational records.
- An ordinary project manager cannot change legal ownership, title, valuation or statutory approval status.
- Every work-item assignment, status transition, evidence upload/review and commitment update creates a traceable audit event.
- External grievance and land-record references remain references; LandDesk does not become the legal source of truth.
- A project can export its authorised operational records without exporting another project's information.

