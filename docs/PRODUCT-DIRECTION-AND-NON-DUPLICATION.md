# LandDesk product direction: avoid duplicating Sierra Leone's land systems

**Decision date:** 5 December 2026  
**Developer:** Koroma Leone Tech  
**Product:** LandDesk  
**Positioning:** Project Land Access and Resettlement Operations  
**Status:** Repositioning decision and prototype roadmap. This is not an approved government system, legal opinion, statutory register or compliance certification.

## Executive decision

Do not build another national land-information system, title register, cadastral map portal, public land-service application portal, statutory fee-payment portal or general land-grievance portal.

The Ministry of Lands publicly advertises online applications and status tracking for building permits, land registration, cadastral surveys, country planning, state-land leases and statutory payments. The National Land Commission (NLC) describes its own Digital Land Portal/LMIS as under development, with land searches, online applications, payments and cadastral maps planned. The Sierra Leone Land Administration Project (SLLAP), led by the Ministry with World Bank support, includes an integrated land information system and systematic recording/registration of land rights. The Government's November 2026 FY2027 Budget Speech says it plans to operationalise the digital land registry and LMIS in 2027.

A second product in those categories would risk competing with or duplicating national systems. The recommended product lane is narrower and complementary:

> **LandDesk helps project owners and implementation teams plan, assign, document and monitor land-access and development-induced resettlement work associated with a specific development project.**

This is a project-operations system, not the source of truth for legal land ownership. It organises operational evidence and follow-up while statutory decisions, authoritative land records, valuation determinations and official grievance channels remain with competent institutions.

## What the public evidence shows

### Ministry of Lands, Housing and Country Planning

The Ministry's public portal advertises online applications and status tracking for building permits, land registration, cadastral surveys, country planning, state-land lease administration and statutory payments. Published service descriptions include document submission, review, payment and service outputs.

Official portal: https://app.molhcp.gov.sl/

The Ministry also publishes service forms and operating procedures for planning permits, construction permits, cadastral surveys and land-file checks. Public material does not prove that every internal process is fully digitised or that all directorates are integrated in production.

### National Land Commission

The NLC Digital Land Portal describes planned land searches, online registration applications, secure payments and interactive cadastral maps. The page currently describes the portal as under development, with a pilot phase coming soon.

Portal: https://www.nlc.gov.sl/digital-portal

The NLC's published mandate and services include land-rights registration, customary land recording, dispute resolution and land-governance functions. LandDesk must not replicate these statutory functions or represent its own workflow entries as official decisions.

### Sierra Leone Land Administration Project

SLLAP's published components include development of an integrated Land Information System and recording/registration of land-tenure rights. The project describes an information system intended to support land-tenure and land-use information, storage, retrieval, analysis and decision-making. Recent SLLAP updates describe preparatory work for land-rights recording and registration in pilot chiefdoms.

Project overview: https://sllap.molhcp.gov.sl/  
Land Information System component: https://sllap.molhcp.gov.sl/project-components/  
Land-tenure recording and registration component: https://sllap.molhcp.gov.sl/3-recording-and-registration-of-land-tenure-rights/

### Government's FY2027 budget direction

The Government's November 2026 Budget Speech says it plans to operationalise the digital land registry and LMIS, extend NLC offices and link the land registry with the collateral registry. It also describes a register of investment-ready land in selected agricultural and industrial zones.

Budget speech: https://mof.gov.sl/wp-content/uploads/2026/11/Budget-Speech-November-2026.pdf

The Ministry's public-facing service portal and the work to operationalise authoritative registry/LMIS capabilities are related but distinct initiatives. Their exact production capabilities, data ownership and integrations must be confirmed with the institutions. LandDesk must not claim to be a national LMIS, land registry or cadastral platform.

### Development-induced resettlement

Sierra Leone's National Development-Induced Resettlement Act, 2023 (Act 20 of 2023) establishes a national framework for planning, implementing and monitoring development-induced resettlement.

Law record: https://sierralii.gov.sl/akn/sl/act/2023/20/eng@2023-06-08

On 9 September 2026, the Sierra Leone News Agency reported that the Ministry of Planning and Economic Development (MoPED) had launched work on regulations to implement the Act. Reported focus areas include identifying affected people, consultation, fair compensation and restoring livelihoods and living conditions. The regulations were being developed at the time of that report. LandDesk must not encode draft requirements as binding rules or claim compliance until final instruments are published and reviewed.

Report: https://www.slena.gov.sl/post/moped-kicks-off-development-of-regulations-for-national-development-induced-resettlement

This creates a distinct operational area worth validating with project implementers and responsible institutions. It does not prove that a paying software market exists; buyer interviews and a bounded pilot remain necessary.

## Product boundary

### LandDesk should support

1. **Project register:** project identity, proponent, implementation unit, sector, site, districts/communities, reference documents, project dates and responsible contacts.
2. **Project work packages:** assigned actions, owners, due dates, status, dependencies, evidence and escalation.
3. **Affected-person case references:** controlled, purpose-limited references to people or households affected by a project. Prefer pseudonymous identifiers and minimum necessary personal data.
4. **Affected-asset and impact records:** evidence references and review status for crops, structures, businesses, access routes or other affected assets. Valuation remains with qualified, authorised valuers.
5. **Consultation and disclosure log:** meetings, locations, dates, languages used, materials disclosed, aggregate participation information, action points and evidence references.
6. **RAP/LRP action tracking:** Resettlement Action Plan and Livelihood Restoration Plan activities, commitments, owners, due dates, evidence, monitoring and completion status.
7. **Compensation progress tracking:** external valuation/entitlement references, approval status and payment status. Do not calculate statutory entitlements, approve compensation, collect funds or claim payment without verified external evidence.
8. **Grievance referral register:** reference and referral/follow-up status for cases lodged through the relevant approved grievance mechanism. Do not replace NLC, MoPED, project or statutory grievance mechanisms.
9. **Evidence and audit:** controlled documents, event history, reviewer comments, approval references, change history and exportable project reports.
10. **Monitoring dashboards:** open actions, overdue commitments, consultation follow-ups, outstanding evidence and project-level progress. These are management indicators, not official government determinations.

### LandDesk must not do

- Issue, register, certify, transfer or validate a land title.
- Determine ownership, customary rights, consent, boundaries or legal eligibility.
- Replace the Ministry's online services, NLC's LMIS/digital portal, OARG records, SLLAP systems or cadastral databases.
- Create authoritative parcel geometries or cadastral maps.
- Perform official valuation or calculate legal compensation entitlements.
- Approve a Resettlement Action Plan or make a statutory resettlement decision.
- Replace official community consultation, statutory grievance redress, tribunals, courts or dispute-resolution bodies.
- Take statutory land-service fees or compensation payments.
- Collect NINs, biometric data, sensitive household information or full identity/title files without an approved lawful basis, access model and retention policy.
- Claim Government endorsement, legal compliance, integration or certification without written evidence.

## Intended customers and users

**Potential paying customers to validate:** mining and industrial project proponents; road, energy, water and other infrastructure project teams; agricultural investment projects; public project implementation units; development partners and contractors responsible for resettlement plans and safeguards.

**Institutional starting point for resettlement-workflow validation:** MoPED and its National Development-Induced Resettlement Directorate, which the Sierra Leone News Agency identified in the September 2026 regulations initiative. The Ministry of Lands and the NLC remain essential statutory counterparts for land rights, land records and related decisions; local councils and project-specific authorities also have roles. No partnership or procurement is implied before agreement.

**Operational users:** project manager, resettlement lead, environmental/social safeguards specialist, community liaison officer, land-access officer, document controller, compensation tracker, supervisor and auditor.

## Differentiation and commercial model

LandDesk is an operational companion to statutory land systems. It stores project execution records and references, not duplicate authoritative land records.

Potential revenue model, subject to validation:
- Annual workspace subscription per project or implementation organisation.
- Paid setup, configuration, approved migration of project records and staff onboarding.
- Optional reporting, support and managed administration services.

Do not charge citizens to access statutory land rights or collect government fees through an unapproved channel. Validate willingness to pay with actual project owners before relying on this model.

## Current software versus target product

The current repository contains reusable foundations: authentication, workspace roles, generic case/work-item workflow, document management, assignments, deadlines, review recommendations and decisions, notifications, audit history and workspace reporting.

The current database and intake screen are still generic service-request/case structures. They do **not** yet provide a project register, structured affected-person/household model, affected-asset inventory, consultation register, RAP/LRP commitments, entitlement tracking or grievance-system references.

Therefore:
- Treat the current application as a prototype while the data model and screens are redesigned.
- Do not enter real affected-person, household, land, compensation, identity or grievance data in the current prototype.
- Do not present the current feature set as a complete resettlement-management product.
- Keep the dedicated LandDesk Supabase project isolated from all SLFA projects.

## Delivery roadmap

### Stage 0 — discovery and authority mapping
- Obtain the final published regulations under Act 20 of 2023 when available.
- Interview MoPED's responsible directorate, project implementation units, project proponents, local councils and affected-community representatives.
- Map who creates, checks, approves, holds and audits each category of record.
- Identify existing project grievance mechanisms and reporting templates.
- Select one willing project organisation and one bounded pilot workflow.
- Complete data-protection, records-retention, safeguarding and security review before real data is collected.

### Stage 1 — project operations foundation
- Add a project register, project membership and project work packages.
- Separate project roles and permissions from platform administration.
- Make assignments, deadlines, evidence references and audit history project-scoped.
- Add import/export templates that preserve references to statutory records.

### Stage 2 — people, assets and consultations
- Add a privacy-minimised affected-person/household register using project identifiers.
- Add affected-asset/impact records with external survey and valuation references.
- Add consultation/disclosure logs and follow-up actions.
- Define field-level access and retention before collecting identifiable data.

### Stage 3 — resettlement plan and delivery monitoring
- Add configurable RAP/LRP action registers, commitments, responsible parties, due dates and evidence.
- Add compensation/entitlement progress tracking as references and statuses only.
- Add livelihood-restoration actions, monitoring and completion evidence.
- Keep legal approvals with the designated authority.

### Stage 4 — grievance referrals, reports and integrations
- Link existing official/project grievance references rather than creating an unauthorised replacement channel.
- Add standard project reports only after templates are confirmed with users.
- Integrate external systems only through approved APIs/data-sharing agreements.
- Add offline field capture and conflict-safe synchronisation only after the core data and security model is stable.

### Stage 5 — pilot evidence and commercial validation
- Pilot with synthetic data first, then approved minimised project data.
- Measure overdue actions, missing evidence, report-preparation time, consultation follow-up and record retrieval.
- Obtain written user acceptance and legal/security approval.
- Confirm subscription or procurement route before scaling.

## Release gates

No production use with real project-affected-person data until the organisation has:
- Named the service owner and data controller.
- Confirmed the lawful basis and purpose for each data field.
- Approved disclosure and consent language where applicable.
- Agreed access segregation, records retention, correction and deletion procedures.
- Approved data hosting, support access and backup/recovery.
- Approved the project's role in official resettlement and grievance processes.
- Completed security and safeguarding reviews.
- Signed off training, incident response and operational support.

## Decision

The non-duplicative direction is **LandDesk — Project Land Access and Resettlement Operations**. The Ministry/NLC/SLLAP maintain or develop statutory land-service and land-information capabilities. LandDesk should focus on execution, evidence and monitoring of land-access and resettlement commitments within individual development projects, with approved links to official institutions.
