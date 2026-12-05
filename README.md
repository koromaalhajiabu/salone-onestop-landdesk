# LandDesk — Project Land Access and Resettlement Operations

**Developer:** Koroma Leone Tech  
**Product:** LandDesk (within the Salone OneStop product initiative)  
**Product direction:** Project land-access and development-induced resettlement operations  
**Current status:** Repositioned prototype for discovery and institutional evaluation. Not approved, commissioned, endorsed or operated by the Government of Sierra Leone.

## What LandDesk is

LandDesk is being developed as a project-operations workspace for organisations implementing development projects that require land access, impact management or resettlement activities. It is intended to help project teams organise assigned actions, affected-person references, supporting evidence, consultation follow-ups, Resettlement Action Plan (RAP) and Livelihood Restoration Plan (LRP) commitments, compensation progress references and project reporting.

The product is deliberately **not** a national land registry, cadastral mapping platform, legal title system or replacement for the Ministry of Lands' online services, the National Land Commission (NLC), OARG, SLLAP or statutory grievance mechanisms.

See [Product Direction and Non-Duplication Decision](docs/PRODUCT-DIRECTION-AND-NON-DUPLICATION.md) for the research and product boundary. The [Project Operations Data Model](docs/PROJECT-OPERATIONS-DATA-MODEL.md) distinguishes implemented project records from later privacy-sensitive modules.

For the broader Ministry target, see the [Ministry-Grade Reference Architecture](docs/MINISTRY-GRADE-REFERENCE-ARCHITECTURE.md). It maps workflows across Surveys and Lands, Country Planning, Housing, GIS and Remote Sensing, Policy/Planning/Project Development, Administration and cross-cutting functions. This is a proposed roadmap, not a claim that those modules are already implemented. The recommended approach is to integrate with official Ministry/NLC systems rather than duplicate statutory registries or decisions.

## Why the product direction changed

The Ministry of Lands publicly advertises online land-service applications, document submission, payments and status tracking. The NLC has a Digital Land Portal/LMIS under development. The Sierra Leone Land Administration Project includes an integrated land information system and land-rights recording/registration. The Government's FY2027 Budget Speech states an intention to operationalise the national digital land registry and LMIS in 2027.

Building another general-purpose national land portal or title register would overlap with those initiatives. LandDesk is therefore being narrowed to project-level land access and resettlement execution: organising work and evidence after a development project is planned, while leaving statutory records and decisions with the responsible authorities.

Sierra Leone's National Development-Induced Resettlement Act, 2023 provides a relevant legal framework. MoPED launched work on implementing regulations in September 2026; final rules and institution-approved processes must be reviewed before LandDesk encodes them or claims compliance.

## Implemented project-operations foundation

The first project-specific release has been added to the repository and the dedicated Supabase database.

- Project register: project code, name, sector, proponent, implementation unit, districts, communities, dates and lifecycle status.
- Project-site register: site code/type, district, chiefdom, community, general location description and approved external site/map references. It stores no cadastral geometry or precise coordinates.
- Affected-asset reference register: project-generated asset reference, asset/impact category, administrative locality, external survey/valuation/land-record references and evidence follow-up status. It does not store owner identity, asset value or compensation amount.
- Project-scoped team membership with Project Manager, Resettlement Lead, Social Safeguards Officer, Community Liaison, Document Controller and read-only Auditor roles.
- Project work-item register with workstream, priority, assignee, internal due date, external reference and status.
- Consultation/disclosure event register with date, community, language, topic, summary, aggregate participant count and follow-up indicator.
- Resettlement Action Plan (RAP) and Livelihood Restoration Plan (LRP) commitment register with milestones, responsible party, internal due date, status and external approval/evidence references.
- Private project evidence upload for PDF, JPEG and PNG files up to 10 MB, with short-lived signed access links.
- Project activity history written by database triggers.
- Row-level security and project-scoped role checks on the new tables and private Storage bucket.
- Responsive project workspace on the GitHub Pages PWA.

Project creation is available to organisation Owners/Administrators through an owner-guarded database function. The creator is automatically added to the project as Project Manager. Other project team members must already be members of the organisation.

The project operations area is now the primary workspace. The old generic land-service case screens are retained in the codebase for historical compatibility but are no longer part of the main navigation.

## Important: what is not implemented yet

These are explicitly **not** delivered in this release:
- A detailed affected-person or household census/identity register.
- A comprehensive affected-asset/impact census, official survey/valuation workflow or cadastral/parcel geometry.
- Automated legal compensation entitlement calculations or payment initiation/reconciliation.
- An authoritative grievance case-management mechanism; LandDesk only intends to store approved referral references in a later phase.
- Official land-title, registration, survey, planning or building-permit decisions.
- Project-site GIS mapping, boundary geometry and offline field capture with conflict-safe synchronisation.
- Approved integrations with MoPED, the Ministry of Lands, NLC, OARG, SLLAP, NCRA or payment providers.

The affected-asset module stores **project-generated reference records and links to external survey/valuation documents only**. It is not a legal asset registry, cadastral record, official valuation, entitlement decision or proof of payment. No person or household identity data or financial amount fields are included.

Use fictional/synthetic project information during the prototype stage. Do not upload real names, NINs, household details, bank details, asset valuations, compensation records, complaint narratives or confidential land documents until the organisation approves the lawful purpose, data controller, access model, hosting, retention, security and safeguarding arrangements.

## What LandDesk will not do

LandDesk will not issue or validate land titles, determine ownership or boundaries, register legal rights, conduct official valuations, calculate statutory entitlements, approve resettlement plans, make statutory decisions, take government fees or replace existing official grievance channels. Those responsibilities remain with competent institutions and authorised professionals.

The product must not claim Government endorsement, legal compliance, interoperability or certification without written evidence.

## Intended customers

Potential customers to validate include mining and industrial project proponents, infrastructure and energy projects, agricultural investment projects, public project implementation units, development partners and contractors responsible for land access and resettlement commitments.

Potential institutional partners include MoPED and its responsible resettlement directorate, the Ministry of Lands, the NLC, local councils and project-specific authorities. No partnership or procurement is implied.

Potential commercial model: project- or organisation-based subscription, plus paid configuration, onboarding, approved data migration and support. This must be validated with actual buyers. LandDesk will not charge citizens for statutory land rights or process official fees through an unapproved channel.

## Architecture

- **Frontend:** static HTML, CSS and JavaScript PWA.
- **Hosting:** GitHub Pages.
- **Identity and data:** dedicated Supabase project for LandDesk.
- **Database:** PostgreSQL with row-level security.
- **Client credentials:** publishable key only. Never expose service-role keys, secret API keys or database passwords in browser code.
- **Offline behavior:** application shell caching only. Database workflows still require a network connection; offline field capture and conflict-safe synchronisation are not implemented.

The LandDesk Supabase project is separate from the SLFA applications. Do not connect SLFA databases to this product.

## Setup

1. Enable GitHub Pages from branch main and the repository root.
2. Configure Supabase Auth with the exact GitHub Pages site URL and redirect URL.
3. Keep only the Supabase publishable key in config.js.
4. Apply the migrations under supabase/migrations in filename order. The project-operations schema is added by:
   - `20261205080400_project_operations_foundation.sql`
   - `20261205080923_enforce_project_creator_identity.sql`
   - `20261205080933_align_project_insert_policy_with_creator_trigger.sql`
   - `20261205081010_add_owner_guarded_project_creation_rpc.sql`
   - `20261205081028_fix_project_member_activity_record_reference.sql`
   - `20261205081801_project_sites_and_affected_asset_references.sql`
5. Test with fictional records and separate test accounts.
6. Do not use real project-affected-person records until the release gates in the product-direction document have been met.

## Government/project deployment readiness

Before any production pilot, the project organisation must approve its service owner, data controller, lawful processing purpose, data fields, access model, retention schedule, hosting, incident response, backups, official referrals, staff training and support.

See:
- [Product Direction and Non-Duplication Decision](docs/PRODUCT-DIRECTION-AND-NON-DUPLICATION.md)
- [Government Deployment Readiness](docs/GOVERNMENT-DEPLOYMENT-READINESS.md)
- [Security and Pilot Checklist](docs/SECURITY-AND-PILOT-CHECKLIST.md)
- [Backup and Recovery Runbook](docs/BACKUP-AND-RECOVERY-RUNBOOK.md)

## Research anchors

- [Ministry of Lands online services](https://app.molhcp.gov.sl/)
- [National Land Commission Digital Land Portal](https://www.nlc.gov.sl/digital-portal)
- [National Land Commission services](https://www.nlc.gov.sl/services)
- [National Development-Induced Resettlement Act, 2023](https://sierralii.gov.sl/akn/sl/act/2023/20/eng@2023-06-08)
- [Sierra Leone News Agency: MoPED begins work on resettlement regulations](https://www.slena.gov.sl/post/moped-kicks-off-development-of-regulations-for-national-development-induced-resettlement)
- [Government FY2027 Budget Speech, November 2026](https://mof.gov.sl/wp-content/uploads/2026/11/Budget-Speech-November-2026.pdf)
