# LandDesk — Ministry-grade reference architecture

**Prepared by:** Koroma Leone Tech  
**Jurisdiction:** Republic of Sierra Leone  
**Product status:** Proposed target architecture; not a Government-approved system  
**Current implementation:** Project Land Access and Resettlement Operations prototype  
**Decision principle:** Digitise Ministry workflows, reduce avoidable paper handling, and integrate with statutory systems without creating a competing land registry.

## 1. Executive recommendation

LandDesk should evolve as a modular **Land and Country Planning Operations Platform**. It should provide a shared operational layer for Ministry directorates and district offices: applications intake, case routing, controlled records, technical reviews, inspections, decisions made by authorised officers, correspondence, reporting and management oversight.

It should not be built as a second National Land Register, National Land Commission Land Management Information System (LMIS), cadastral database, or parallel statutory dispute tribunal. Those functions have designated legal owners. LandDesk should connect to their systems through approved interfaces or controlled references.

The product must distinguish three things in the interface and in its database:

1. **LandDesk operational record:** a case, task, inspection, document movement, project action or workflow status created in LandDesk.
2. **Official institutional record:** the authoritative file, survey record, title, permit, register entry or decision held by the legally responsible institution.
3. **External reference:** the official reference number or verified link that connects the operational record to the authoritative record.

A LandDesk case number must never be presented as a title number, survey approval, planning permit, proof of ownership or statutory decision.

## 2. Institutional fit and division of responsibility

The Ministry's public directorate pages identify Country Planning, Housing, Surveys and Lands, Policy/Planning/Project Development, GIS and Remote Sensing, and Administration functions. Its public materials also list application forms and procedures covering state-land lease or grant applications, planning permits, construction permits and cadastral survey plans.

The National Land Commission Act, 2022 establishes a separate Commission and gives it statutory functions that include land inventories, land registration, land information management and grievance redress. The Act describes the Ministry's role in policy direction, coordination, devolution and support for implementation. The platform design must reflect this legal separation.

| Institutional area | What LandDesk should support | Boundary and approval owner |
|---|---|---|
| Ministry leadership and Permanent Secretary's office | Executive dashboards, decision registers, correspondence oversight, directorate performance, escalations and action tracking | The Ministry defines delegated authority and which decisions require a signed instrument |
| Surveys and Lands | State-land administration workflow, survey-request intake, survey-plan submission checklist, technical review routing, field-job scheduling, inspection notes, approved plan references and controlled file movement | Survey approvals, official survey records, land boundaries and statutory register entries remain with the authorised Ministry/NLC/OARG officers under the applicable law and procedures |
| Country Planning | Planning application intake, completeness checks, plan review, zoning/land-use references, technical comments, site inspections, permit-condition tracking, development-control notices and enforcement follow-up | Planning decisions and permits require the legally authorised planning officer/committee and approved procedures |
| Housing | Government housing programme register, project pipeline, partner coordination, site-readiness tracking, construction milestones, quality inspections, scheme reporting and approved allocation workflow references | Housing programme eligibility, procurement, allocation and financial commitments follow approved government policy and delegated authority |
| GIS and Remote Sensing | GIS data catalogue, map-layer metadata, imagery and survey-data request workflow, map review tasks, version history and authorised map-viewer integration | Authoritative cadastral layers and official geospatial datasets remain in the approved institutional repository; a LandDesk map is not a title or boundary certificate |
| Policy, Planning and Project Development | Policies, legislation and SOP register; strategic plans; programmes; project portfolio; implementation milestones; indicators; donor/project reporting and management actions | Policy approval, national plans and programme commitments remain subject to Ministry/government approval |
| Administration | Inbound/outbound correspondence, records movement, meeting decisions, human-resource administration references, ICT service requests, internal approvals and cross-directorate task routing | Payroll, procurement, accounting and government financial controls should integrate with approved systems rather than be recreated without mandate |
| Internal Audit and assurance | Read-only audit trails, access reviews, exception reports, sampled case files and control testing | Auditors must not be able to create or approve the operational transactions they audit |
| Public and professional users | Service directory, approved forms, application guidance, appointment requests, submission status, requests for missing documents and public notices | Public access must not expose restricted land files, personal information, security-sensitive maps or confidential decisions |
| National Land Commission and decentralised land bodies | Referral references, authorised data exchange, hand-off tracking and reconciliation of responses | NLC, District Land Commissions, Chiefdom Land Committees and Town/Village Area Land Committees retain their statutory functions; LandDesk cannot adjudicate customary or title disputes |

## 3. Proposed product modules

### 3.1 Unified service intake and case management

Create one controlled intake layer for Ministry services selected by the Ministry. It should support configurable service types rather than hard-coded legal rules.

Core capabilities:
- Public service catalogue with plain-language eligibility guidance, published forms and current SOP links.
- Assisted counter intake for citizens who cannot submit online.
- Unique operational reference, submission receipt and application checklist.
- Secure document submission with permitted file types, size limits, malware scanning and upload audit.
- Completeness checks, missing-document requests and resubmission.
- Directorate, district office, service type and responsible officer routing.
- Queue ownership, due dates, escalation and configurable service standards.
- Applicant status tracking and approved SMS/email notifications.
- Appointment and site-visit scheduling.
- Closure reason, decision reference, service feedback and controlled archive.

Existing Ministry portals and processes must be mapped before building a replacement screen. Where a service is already online, LandDesk should integrate or deep-link to the approved service and focus on internal workflow gaps unless the Ministry directs otherwise.

### 3.2 Surveys and Lands operations

This module should digitise the administrative workflow around surveys and state-land services while preserving the legal and technical authority of the designated officers.

Capabilities:
- State-land application intake and document checklist.
- File and parcel-reference indexing, without treating an application as proof of an interest.
- Site-inspection scheduling, assignment, field notes and inspection evidence.
- Survey request intake and assignment to authorised technical staff.
- Licensed-surveyor and submitted-plan reference checks against the authoritative source.
- Survey-plan completeness checklist, technical comments, revision history and resubmission.
- Approval workflow with maker-checker separation and recorded approving authority.
- State-land lease/grant workflow, conditions register, renewal reminders and expiry tracking where authorised.
- Record-room file checkout, transfer, return and missing-file escalation.
- Official register and certificate references with verification links where an approved service exists.

Do not create or edit legal parcel boundaries, ownership records, title status or survey certification in LandDesk unless the responsible authority expressly commissions that function and supplies the approved data model, security model and legal operating procedure.

### 3.3 Country Planning and development control

Capabilities:
- Planning-permit and development-control intake.
- Application completeness and technical-review checklists.
- Structure-plan and local-plan document register.
- Zoning and land-use reference layers from approved GIS sources.
- Planner assignment, technical comments and revision requests.
- Site inspection scheduling, geo-tagged evidence where approved, and inspection reports.
- Permit conditions, commencement and completion checks.
- Enforcement notices, compliance actions, follow-up dates and closure evidence.
- Decision and permit reference tracking, with controlled document issue only when the authorised officer completes the approved workflow.

The workflow must use the Ministry's current approved legislation, regulations, service standards, checklists and SOP versions. Do not infer permit eligibility or make automated legal determinations from a map overlay.

### 3.4 Housing programmes and project delivery

Capabilities:
- Government housing programme and scheme register.
- Housing development pipeline by location, implementing partner, funding source and stage.
- Land/site readiness references linked to the responsible land authority.
- Design, construction, supervision and quality-assurance milestone tracking.
- Inspection and defect register.
- Affordable-housing initiative monitoring and partner commitments.
- Scheme application and allocation workflow only after approved eligibility rules, decision authorities, appeals and audit controls are supplied.
- Programme dashboards for delivery, costs and milestones using approved financial data.

LandDesk should not originate mortgage lending, credit scoring or beneficiary selection policy. It should not make an allocation decision unless the Ministry supplies a formally approved and auditable process.

### 3.5 GIS and Remote Sensing coordination

Capabilities:
- Catalogue of official map services, raster imagery, survey datasets and metadata.
- Map-layer owner, custodian, source, coordinate reference system, accuracy, scale, date and version.
- Request and approval workflow for map products and geospatial extracts.
- Integration with the Ministry's approved GIS and Remote Sensing environment.
- Role-restricted map viewing and download logging.
- Change history and data-quality issue reporting.
- Optional field evidence capture with an accuracy and source label.

The first GIS release should consume authorised map services. It should not become a second cadastral repository. Every map view must state its source and whether it is reference-only or authoritative.

### 3.6 Policy, planning, programmes and projects

Capabilities:
- Policy, legislation, regulation and SOP register with version, owner, approval date and effective date.
- Ministry strategic-plan and directorate work-plan tracking.
- Programme and project portfolio with budgets and milestones sourced from approved records.
- Risk, issue, dependency and decision registers.
- Development-partner deliverables and reporting calendar.
- Indicator definitions, baselines, targets, results and evidence.
- Management actions and escalation tracking.

The existing LandDesk Project Operations module belongs here as an initial specialised module for development projects involving land access and resettlement.

### 3.7 Administration, correspondence and records

Capabilities:
- Inbound and outbound correspondence register.
- Digital file index with official file number, subject, originating office, custodian, classification and retention category.
- Paper-file movement register showing who received, transferred and returned a physical file.
- Scanning and document indexing with duplicate detection and version control.
- Meeting agenda, minutes, action points and decision references.
- Staff directory, directorate structure, office locations and delegated role assignments.
- Internal ICT/service desk requests.
- Procurement, budget and payment workflow references linked to approved government financial systems.
- Internal audit action register and management response tracking.

A scanned document should not automatically be treated as an original, certified copy or legally signed instrument. The records policy must define what is an official electronic record, what needs an original, who can certify a copy and how long records are retained.

### 3.8 Grievance intake and statutory referrals

Capabilities:
- General service complaint intake and routing.
- Confidential land-related grievance referral reference where permitted.
- Receiving body, referral date, acknowledgement, follow-up status and closure reference.
- Restricted access, conflict-of-interest declaration and full access audit.
- Separate reporting for service complaints versus land-tenure disputes.

LandDesk must not determine customary rights, settle title disputes, issue tribunal outcomes or replace courts, the NLC, District Land Commission ADR units, Chiefdom Land Committees or other statutory mechanisms. The receiving authority keeps the substantive case file and decision.

### 3.9 Finance and statutory-fee reconciliation

Capabilities:
- Approved service fee catalogue with version/effective date.
- Invoice/payment reference generated by the authorised government payment service.
- Payment status returned by an approved gateway or treasury interface.
- Receipt reference and reconciliation exception queue.
- Fee waiver/exemption workflow only when approved by law and the responsible authority.
- Revenue and reconciliation reports for authorised finance staff.

LandDesk must never ask for mobile-money PINs, one-time passwords or card security codes. It must not hold citizens' funds or receive government fees into the developer's account. Use an approved government payment/treasury channel and keep government revenue separate from software subscription charges.

### 3.10 Executive reporting and monitoring

Provide role-specific dashboards for the Minister's office, Permanent Secretary, directorate heads, district offices and auditors.

Recommended indicators:
- Applications received, completed, returned and pending by service and office.
- Median and percentile processing time by workflow stage.
- Cases overdue against the approved service standard.
- Files awaiting technical review, inspection, decision or document issue.
- Survey-plan review turnaround and rework rates.
- Permit and inspection pipeline.
- State-land lease milestones and expiries where authorised.
- Housing programme delivery and inspection progress.
- Project and resettlement commitments overdue.
- Records movement and retrieval time.
- Payment reconciliation exceptions, not merely payment attempts.
- User access anomalies, unresolved audit findings and failed integrations.

Every dashboard must show the reporting period, data source, last refresh time, definition and exclusions. Do not publish invented performance percentages or compare directorates using metrics that have not been agreed.

## 4. Shared workflow engine

All modules should use a configurable workflow engine rather than separate hard-coded status logic.

A typical administrative lifecycle is:

1. Received — a submission is acknowledged and timestamped.
2. Completeness review — required items are checked.
3. Assigned — an accountable officer and office are recorded.
4. Technical review — comments and evidence are recorded.
5. Inspection or consultation — scheduled and completed where required.
6. Correction requested — applicant or originating office is asked to address specified gaps.
7. Recommendation — a named officer records a recommendation.
8. Authorised decision — only the designated authority records the decision.
9. Issue or hand-off — approved output or external reference is recorded.
10. Closed and archived — closure reason, official reference and retention category are recorded.

Workflows must be configurable by service and legal procedure. Some services will not use every step. The system must support returns, appeals, withdrawal, suspension, expiry and reopening with a recorded reason.

### Control rules

- Maker-checker: the person preparing a recommendation cannot approve it where separation of duties is required.
- Delegation: acting authority must have a start/end date, scope and approving reference.
- No silent edits: material changes retain old and new values, actor, timestamp and reason.
- No delete to hide a decision: use cancellation, supersession or archive states with justification.
- No self-approval of a user's own privileged access.
- An approval must record the authority, role, date, document/reference and applicable policy version.
- A system administrator cannot be presumed to have legal decision-making authority.
- Emergency access must be time-limited, justified and reviewed.

## 5. User roles and access structure

Access should be assigned by institution, directorate, district, service and record classification. A user should see only the work required for their duty.

Suggested roles:
- Ministry System Owner — designated senior accountable officer; approves service configuration and institutional access policy.
- Ministry Platform Administrator — manages users, reference data and configuration; no automatic right to approve land or planning decisions.
- Permanent Secretary / Executive Viewer — cross-directorate oversight and authorised escalations.
- Directorate Head — oversight and approvals explicitly delegated to that office.
- Service Manager — queue assignment, workload and service-standard oversight.
- Case/Records Officer — application intake, indexing, completeness and file movement.
- Survey Officer / Technical Reviewer — assigned technical review tasks within scope.
- Country Planner / Development-Control Officer — planning review and inspection functions within scope.
- Housing Programme Officer — housing-project and scheme records within scope.
- GIS Officer — metadata and approved geospatial layer tasks.
- Inspector / Field Officer — assigned inspections and field reports.
- Finance Officer — approved fee and reconciliation views; no access to unrelated personal/technical files.
- Legal Officer — legal review and restricted records as authorised.
- Internal Auditor — read-only access to approved evidence and audit history.
- District Office User — district-scoped records and assignments.
- External NLC / statutory partner user — only specifically shared referrals or records under a written agreement.
- Applicant / Professional User — own submitted requests and public information only.
- Support Engineer — technical diagnostics with no default access to confidential case documents.

For the current prototype, do not create all these roles as selectable options until the permissions and workflows are implemented and tested. The list is a target access design, not a statement that those accounts already exist.

## 6. Data, records and interoperability architecture

### Source-of-truth register

Before integrations are built, each information class must have a named authoritative owner.

| Information class | System of record | LandDesk role |
|---|---|---|
| Legal land title and registered interests | Legally authorised land registry / NLC / OARG arrangement as confirmed by government | Reference, request and status hand-off only unless formally integrated |
| Cadastral geometry and certified survey datasets | Authorised cadastral/geospatial custodian | View approved services and record source/version |
| Ministry applications and internal administrative work | Ministry-approved service and workflow owner | Intake, routing, work tracking and evidence |
| Planning and building-control decisions | Legally authorised planning authority | Workflow and signed decision reference |
| Government fees and receipts | Approved treasury/payment service | Invoice reference, status and reconciliation |
| Resettlement project implementation records | Project owner/implementation unit under the applicable framework | Project actions, consultations, commitments and monitoring |
| Statutory grievance and tribunal decisions | Competent grievance body, NLC body or court | Referral and response tracking only |

### Integration rules

- Prefer documented, versioned APIs and government-approved exchange services.
- Use written data-sharing agreements and purpose-limited service accounts.
- Read from authoritative sources rather than copying them into an unofficial duplicate register.
- Store upstream record identifiers, timestamps, data source and last successful synchronisation.
- Log imports, exports, rejected rows and reconciliation actions.
- If there is no approved API, use controlled exports/imports with an authorised operator and reconciliation log.
- Never scrape a private government portal or bypass its access controls.
- Provide an integration failure queue and a manual fallback route.

## 7. Security, privacy and records governance

Production readiness requires substantially more than login and row-level security.

Minimum controls:
- Government-approved hosting, procurement, data ownership and exit arrangements.
- Separate development, test, staging and production environments.
- MFA for privileged users and strong account recovery.
- Least-privilege access with directorate, district and record-level scope.
- Encryption in transit and at rest; secrets stored server-side.
- Private document storage, malware scanning, file-type validation and download audit.
- Append-only security and decision audit logs, with protected retention.
- Regular access reviews and immediate offboarding when roles change.
- Time-limited privileged support access with approval and session logging.
- Backup encryption, tested restoration, disaster recovery and continuity exercises.
- Incident response, breach escalation and vendor notification procedures.
- Vulnerability management, dependency scanning and independent penetration testing.
- Records classification, retention, archive transfer, legal hold and approved disposal.
- Privacy impact assessment and data minimisation before any personally identifiable data is collected.
- Accessibility testing against WCAG 2.2 AA and user testing on low-cost Android devices and slow connections.

The Right to Access Information Act, 2013 is relevant to public-records management. A Data Protection and Right to Access Information Bill was reported as having passed its second reading on 12 November 2026; do not treat a bill as enacted law. Legal counsel must verify the current legal position and applicable rules immediately before deployment.

### Hosting decision

The current GitHub Pages plus Supabase prototype is suitable for controlled demonstrations with synthetic data. The current Supabase free-plan project and public demo hosting must not be represented as an approved government production environment. A production hosting, data location, support and disaster-recovery architecture must be selected and approved by the Government through its ICT, security, procurement and legal processes.

## 8. Offline and field operations

The Ministry has district and field workflows that may operate under intermittent connectivity. A later mobile/offline capability should support:
- Encrypted device-bound local storage.
- Offline draft capture for assigned inspections and field tasks.
- Unique operation IDs and duplicate submission prevention.
- Clear pending, synchronised, rejected and conflict states.
- Server acknowledgement before a record is treated as officially received.
- Conflict resolution and supervisor review.
- Remote session revocation and secure local-data wipe.
- Device inventory and loss reporting.

Do not permit an offline device to issue an official title, permit, survey approval, fee receipt or statutory decision. Those transactions require verified server-side authority and audit.

## 9. Implementation sequence

A Ministry-wide rollout should be commissioned in phases. Do not attempt every directorate at once.

### Phase 0 — discovery and institutional approval
- Interview the Permanent Secretary's office, directorate heads, district staff, records officers, finance, internal audit, ICT, legal staff, NLC and relevant local institutions.
- Inventory the current portals, databases, paper registers, SOPs, legal authority and integration options.
- Map every target service from receipt to final output.
- Document data ownership, role authority, service standard, fees and retention.
- Select one pilot service and define success measures.
- Obtain a written scope and technical approval.

### Phase 1 — secure administrative foundation
- Staff and office directory.
- Role and delegated-authority management.
- Application/case routing and configurable queues.
- Document register and paper-file movement log.
- Audit history, notifications, search and basic management reporting.
- Accessibility and security controls.
- Use synthetic data for user acceptance testing.

### Phase 2 — one bounded directorate pilot
Select one high-value workflow with a willing service owner. A planning-permit workflow, survey-plan review workflow or state-land file-tracking workflow may be evaluated against the Ministry's current SOPs. The Ministry must choose the pilot after current systems are mapped. Do not replace an existing public portal merely to demonstrate LandDesk.

### Phase 3 — additional directorates
Add Housing, GIS, Policy/Planning/Project Development and further Surveys and Lands / Country Planning workflows only after the first pilot passes acceptance and the relevant directorate signs off.

### Phase 4 — interoperability
Connect approved Ministry and NLC systems, payment services, GIS services and other government platforms through documented interfaces and data-sharing authority.

### Phase 5 — district rollout and operational assurance
Train users, provide support, test offline field workflows, measure service performance and conduct periodic access, records, security and disaster-recovery reviews.

## 10. Pilot success measures

Measure a baseline before switching on the pilot. Suggested targets should be agreed by the Ministry rather than invented by the developer.

- Time to locate a paper or digital file.
- Time from submission to completeness review.
- Time spent waiting at each workflow stage.
- Percentage of applications returned because required documents were missing.
- Number of duplicate or untraceable file references.
- Number of overdue assignments.
- Time required to prepare monthly management reports.
- Percentage of file movements with a recorded custodian.
- Percentage of decisions with a complete approval trail.
- User adoption and citizen feedback.
- Integration failure and reconciliation rates.
- Security incidents and unauthorised access attempts.

A paper-reduction claim should be measured by process. Record which paper forms, registers and duplicate copies are retired, which signed originals must remain, and what legal/records authority approves each change.

## 11. What is implemented today versus what is proposed

The current deployed LandDesk prototype is a project-operations product. It includes a project register, project membership, work items, consultation events, RAP/LRP commitment tracking, project-site references, affected-asset references, private project evidence and activity history.

The following are not yet implemented as Ministry-grade production modules: public service intake, state-land and lease administration, survey-plan workflow, cadastral/GIS integration, planning-permit processing, development-control inspections, housing programme management, Ministry correspondence/records management, statutory-fee reconciliation, NLC data exchange, comprehensive grievance routing, and government-wide identity, hosting and disaster recovery.

No user, official or proposal should be told these modules are live until they have been built, security-tested, accepted by the responsible institution and formally authorised for use.

## 12. Source material for institutional validation

These sources are starting points for requirements workshops. They are not substitutes for legal advice, approved internal SOPs or direct confirmation from the responsible institutions.

- Ministry of Lands, Housing and Country Planning — mandate: https://molhcp.gov.sl/about-us/
- Ministry directorates: https://molhcp.gov.sl/about-us/mlhcp-directorates/
- Surveys and Lands Directorate: https://molhcp.gov.sl/directorate-of-surveys-and-lands/
- Country Planning Directorate: https://molhcp.gov.sl/directorate-of-country-planning/
- Housing Directorate: https://molhcp.gov.sl/directorate-of-housing/
- Ministry Administration Division: https://molhcp.gov.sl/about-us/administration/
- Ministry applications and SOPs: https://molhcp.gov.sl/forms-sops/
- National Land Commission Act, 2022: https://sierralii.gov.sl/akn/sl/act/2022/19/eng@2022-09-23
- Customary Land Rights Act, 2022: https://sierralii.gov.sl/akn/sl/act/2022/20/eng@2022-09-23
- National Land Commission Digital Land Portal: https://www.nlc.gov.sl/digital-portal
- Sierra Leone Land Administration Project: https://sllap.molhcp.gov.sl/
- Right to Access Information Act, 2013: https://sierralii.gov.sl/akn/sl/act/2013/2/eng@2013-10-31
- Ministry of Information report on the Data Protection and Right to Access Information Bill, 2026: https://moice.gov.sl/data-protection-and-right-to-access-information-bill-passes-second-reading-in-parliament/

## 13. Final product position

LandDesk should become the Ministry's modular operational workflow layer only if the Ministry chooses to procure, own and govern it. Its value proposition is fewer untracked files, fewer manual hand-offs, clearer responsibility, controlled records, faster retrieval, measurable service standards and better management oversight.

It must work alongside the National Land Commission, existing Ministry services, OARG and SLLAP systems. It must not claim to replace their legal records or authority.

The commercially and technically sound route is to prove one Ministry-approved workflow, document measurable results, and expand directorate by directorate.
