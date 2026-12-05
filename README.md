# LandDesk — Project Land Access and Resettlement Operations

**Developer:** Koroma Leone Tech  
**Product:** LandDesk (within the Salone OneStop product initiative)  
**Product direction:** Project land-access and development-induced resettlement operations  
**Current status:** Repositioned prototype for discovery and institutional evaluation. Not approved, commissioned, endorsed or operated by the Government of Sierra Leone.

## What LandDesk is

LandDesk is being developed as a project-operations workspace for organisations implementing development projects that require land access, impact management or resettlement activities. It is intended to help project teams organise assigned actions, affected-person references, supporting evidence, consultation follow-ups, Resettlement Action Plan (RAP) and Livelihood Restoration Plan (LRP) commitments, compensation progress references and project reporting.

The product is deliberately **not** a national land registry, cadastral mapping platform, legal title system or replacement for the Ministry of Lands' online services, the National Land Commission (NLC), OARG, SLLAP or statutory grievance mechanisms.

See [Product Direction and Non-Duplication Decision](docs/PRODUCT-DIRECTION-AND-NON-DUPLICATION.md) for the research, product boundary, evidence and roadmap. See also the [Proposed Project Operations Data Model](docs/PROJECT-OPERATIONS-DATA-MODEL.md) for the planned tables, permissions, privacy controls and pilot scope.

## Why the product direction changed

The Ministry of Lands publicly advertises online land-service applications, document submission, payments and status tracking. The NLC has a Digital Land Portal/LMIS under development. The Sierra Leone Land Administration Project includes an integrated land information system and land-rights recording/registration. The Government's FY2027 Budget Speech states an intention to operationalise the national digital land registry and LMIS in 2027.

Building another general-purpose national land portal or title register would overlap with those initiatives. LandDesk is therefore being narrowed to project-level land access and resettlement execution: organising work and evidence after a development project is planned, while leaving statutory records and decisions with the responsible authorities.

Sierra Leone's National Development-Induced Resettlement Act, 2023 provides a relevant legal framework. MoPED launched work on implementing regulations in September 2026; final rules and institution-approved processes must be reviewed before LandDesk encodes them or claims compliance.

## Current software foundation

The existing prototype includes reusable capabilities:
- Supabase authentication and account recovery.
- Workspace membership and role-based access.
- Generic case/work-item intake and register.
- Private, case-linked supporting-document management.
- Officer/reviewer workflows and supervisor decision separation.
- Case assignment, target dates and reminders.
- In-app notifications and activity history.
- Workspace-level reporting and CSV exports.
- Progressive web app shell for desktop and Android.

These are general workflow foundations. The current data model is still a generic service-request/case structure.

## Important: what is not implemented yet

The current software does **not** yet implement a complete project land-access/resettlement data model. The following are roadmap items, not delivered features:
- Project and project-site register.
- Structured affected-person/household references.
- Affected-asset and impact inventory.
- Consultation and disclosure register.
- RAP/LRP commitments and action tracking.
- Compensation/entitlement progress records linked to external approvals and evidence.
- Project-specific grievance referral references and approved integrations.
- Offline field capture with conflict-safe synchronisation.

Do not enter real affected-person, household, identity, land, compensation or grievance data into the current prototype. Use synthetic test records until the project data model, privacy controls, institutional authority and pilot process have been reviewed and approved.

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
4. Apply the migrations under supabase/migrations in their documented order.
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
