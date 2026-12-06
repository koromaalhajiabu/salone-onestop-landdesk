# LandDesk — Land Access, Resettlement and Project Delivery Assurance

**Developer:** Koroma Leone Tech  
**Product:** LandDesk (within the Salone OneStop product initiative)  
**Selected product lane:** Project-level land-access and development-induced resettlement assurance  
**Current status:** Working project-operations prototype; institutional discovery, role testing and production assurance remain outstanding. Not approved, commissioned, endorsed or operated by the Government of Sierra Leone.

## What LandDesk is

LandDesk is a project-level workspace for coordinating land-access and development-induced resettlement activities. It connects project sites and impact references with assigned actions, consultation follow-ups, RAP/LRP commitments, evidence and external-authority references.

Its intended value is to make project commitments traceable: who is responsible, what is due, what evidence exists, what is overdue and which external institution holds the next statutory action.

LandDesk is **not** a national land registry, title service, cadastral/GIS authority, Ministry-wide ERP, public land-service portal, payment gateway or statutory grievance mechanism.

## Why this is the selected product lane

Sierra Leone already has Ministry land-service application links, an NLC Digital Land Portal/LMIS initiative, the SLLAP Land Information System and land-tenure registration programme, OARG land-registration processes and project-specific grievance channels. Public pages do not establish that every advertised or planned workflow is fully live, so institutional discovery must confirm the actual systems of record and operational state.

Building another public application portal, title register, cadastral map or grievance system would risk duplication. LandDesk therefore focuses on a different operational layer: coordinating the delivery and evidence of project-level land-access and resettlement commitments.

See:
- [Product Direction and Non-Duplication Decision](docs/PRODUCT-DIRECTION-AND-NON-DUPLICATION.md)
- [Institutional Acceptance and Pilot Plan](docs/INSTITUTIONAL-ACCEPTANCE-AND-PILOT-PLAN.md)
- [Systems Landscape and Non-Duplication Map](docs/MINISTRY-GRADE-REFERENCE-ARCHITECTURE.md)
- [Project Operations Data Model](docs/PROJECT-OPERATIONS-DATA-MODEL.md)
- [Project Role Permission and Acceptance Tests](docs/PROJECT-ROLE-ACCEPTANCE-TESTS.md)
- [Security Hardening and Pilot Acceptance Record](docs/SECURITY-HARDENING-AND-PILOT-ACCEPTANCE.md)
- [Production Readiness and Controlled Pilot Release Plan](docs/PRODUCTION-READINESS-AND-CONTROLLED-PILOT.md)
- [Live Production Readiness Review — 6 December 2026](docs/PRODUCTION-READINESS-REVIEW-2026-12-06.md)
- [Platform Control Centre Operations](docs/PLATFORM-CONTROL-CENTRE-OPERATIONS.md)
- [Reporting a security vulnerability](SECURITY.md)
- [License and usage terms](LICENSE)

## Implemented project-operations foundation

The current application includes an Assurance Dashboard and rule-based Internal Project Readiness Review. These are read-only summaries generated from the selected project's records, with CSV/JSON export and a printable report. They do not make statutory decisions or save a separate readiness status.

The current application includes:
- Project register: project code, name, sector, proponent, implementation unit, districts, communities, dates and status.
- Project-site references: site code/type, administrative locality, general location and external site/map references; no cadastral geometry or precise coordinate layer.
- Affected-asset references: project-generated reference, category, impact type, locality, external survey/valuation/land-record references and evidence status; no owner identity, asset value or compensation amount.
- Project-scoped team membership: Project Manager, Resettlement Lead, Social Safeguards Officer, Community Liaison, Document Controller and read-only Auditor.
- Work items with workstream, priority, assignee, due date, external reference and status.
- Consultation/disclosure event records with date, community, language, topic, group-level summary, aggregate participant count and follow-up.
- RAP/LRP commitments with milestones, responsible party, due dates, status and external approval/evidence references.
- Private project evidence for PDF/JPEG/PNG files up to 10 MB, with expiring signed access links. Client roles cannot delete evidence metadata or Storage objects; corrections should be recorded as a superseding upload.
- Trigger-generated project activity history.
- Project Assurance Dashboard: open and overdue work, outstanding commitments, overdue commitments, consultation follow-ups, asset evidence follow-ups, external referrals and evidence counts.
- Internal Project Readiness Review: deterministic checks for project profile, team coverage, action accountability, site references, asset follow-up, consultation follow-up, RAP/LRP accountability, completed-commitment evidence and activity history.
- Authorised project report export to CSV and JSON, plus a browser print view. Exports are limited to records already visible to the signed-in user.
- Row-level security and project-scoped role checks on the project-operations tables and private evidence bucket.
- Responsive project workspace on GitHub Pages PWA.

The Developer Panel includes a Platform Control Centre for system-wide Active, Read-only and Frozen modes; workspace suspension/restoration; and individual registered-account suspension/restoration. These actions are database-enforced, protected by a verified TOTP/AAL2 requirement, and recorded in a private platform-control audit log. Account suspension also uses a JWT-protected server-side Supabase Edge Function to apply an Auth ban. See [Platform Control Centre Operations](docs/PLATFORM-CONTROL-CENTRE-OPERATIONS.md). These controls have not yet been validated with separate operational-role test accounts.

## Not implemented / not approved

The current release does not provide:
- a detailed affected-person or household identity/census register;
- official asset inventory, survey, valuation or cadastral mapping;
- legal compensation-entitlement calculation or payment initiation/reconciliation;
- a statutory or project grievance case-management system;
- official land-title, survey, planning, building-permit or state-land decisions;
- approved integration with the Ministry, NLC, OARG, SLLAP, MoPED, NCRA or payment providers;
- offline data-entry and conflict-safe synchronisation;
- Ministry-wide records, HR, finance, procurement or directorate ERP modules;
- project-readiness gates and validated inter-agency hand-off workflows.

Do not upload real affected-person identity, household, NIN, bank, valuation, compensation, complaint narrative or confidential land information until the responsible organisation approves the lawful purpose, data controller, access model, hosting, retention, security and safeguarding arrangements.

## Current product decision

Build only the project-level assurance workflow validated by a real project sponsor. Do not expand into existing Ministry, NLC, OARG or SLLAP functions. The first proposed pilot is Project Land-Access and Resettlement Commitment Assurance on one willing development project, with synthetic data first and a signed pilot scope before real data use.

## Architecture

- **Frontend:** static HTML, CSS and JavaScript PWA.
- **Prototype hosting:** GitHub Pages.
- **Identity and data:** dedicated Supabase project for LandDesk.
- **Database:** PostgreSQL with row-level security.
- **Client credentials:** publishable key only. Never expose service-role keys, secret API keys or database passwords in browser code.
- **Offline behaviour:** application-shell caching only. Database-backed authentication and project workflows require a network connection.
- **Production:** requires a government/project-approved hosting, data-governance, security, support and disaster-recovery decision. The current GitHub Pages/Supabase free-plan prototype is not approved for confidential production records.

The LandDesk Supabase project is separate from the SLFA applications. Do not connect SLFA databases to this product.

## Setup

1. Enable GitHub Pages from branch main and repository root.
2. Configure Supabase Auth with the exact GitHub Pages site URL and redirect URL.
3. Keep only the Supabase publishable key in config.js.
4. Apply migrations under supabase/migrations in filename order. The project-operations schema is added by:
   - 20261205080400_project_operations_foundation.sql
   - 20261205080923_enforce_project_creator_identity.sql
   - 20261205080933_align_project_insert_policy_with_creator_trigger.sql
   - 20261205081010_add_owner_guarded_project_creation_rpc.sql
   - 20261205081028_fix_project_member_activity_record_reference.sql
   - 20261205081801_project_sites_and_affected_asset_references.sql
   - 20261205085136_restrict_project_team_membership_to_workspace_admins.sql
   - 20261205085358_make_project_evidence_immutable_to_client_roles.sql
   - 20261205103906_harden_landdesk_mfa_status_invoker.sql
5. Test only with fictional/synthetic records until all pilot and production gates are approved.
6. Test with separate role accounts before any controlled pilot.

## Government and project deployment readiness

A production pilot requires written approval of the service owner, data controller, lawful purpose, data fields, access model, records retention, hosting, incident response, backups, official referrals, training, support and procurement route.

See [Institutional Acceptance and Pilot Plan](docs/INSTITUTIONAL-ACCEPTANCE-AND-PILOT-PLAN.md) for the discovery workshop, pilot boundaries, acceptance tests and benefit measurements.

## Official research anchors

- [Ministry of Lands online services](https://molhcp.gov.sl/apply-for-services-online/)
- [National Land Commission Digital Land Portal](https://www.nlc.gov.sl/digital-portal)
- [Sierra Leone Land Administration Project](https://sllap.molhcp.gov.sl/)
- [National Development-Induced Resettlement Act, 2023](https://sierralii.gov.sl/akn/sl/act/2023/20/eng@2023-06-08)
- [MoPED resettlement regulations initiative](https://www.slena.gov.sl/post/moped-kicks-off-development-of-regulations-for-national-development-induced-resettlement)
- [National Public Procurement Authority — legislation](https://nppa.gov.sl/acts-and-regulations/)
- [Data Protection and Right to Access Information Bill — second reading report](https://moice.gov.sl/data-protection-and-right-to-access-information-bill-passes-second-reading-in-parliament/)

LandDesk is a Koroma Leone Tech prototype and proposal. It must not be presented as an official Government of Sierra Leone service or as legally certified.


## Project Delivery Assurance & Institutional Coordination

The project workspace includes registration and onboarding, a project-level assurance/readiness review, a project-scoped Institutional Responsibility Matrix, and a cross-project delivery portfolio for projects visible to the signed-in account. Portfolio metrics are constrained by the existing project row-level security model. Project reports support CSV, JSON and print-to-PDF output.

The responsibility matrix records coordination references from approved project plans or written agreements; it does not allocate or delegate statutory powers, certify institutional acceptance or replace official institutional records. Portfolio summaries are operational indicators, not Government-wide statistics or independent performance findings. The Pilot Acceptance & Testing Centre retains manually recorded evidence and does not automatically pass tests. Continue to use synthetic data until an authorised institutional pilot, data governance, separate-account tests, backup/restore drills and independent security review are complete.
