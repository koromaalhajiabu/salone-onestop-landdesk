# LandDesk — institutional acceptance and pilot plan

**Owner / developer:** Koroma Leone Tech  
**Product:** LandDesk — Land Access, Resettlement and Project Delivery Assurance  
**Status:** Proposal and prototype plan only; no Government approval, partnership or procurement is implied.

## 1. Purpose

This plan converts LandDesk's product direction into a realistic route for evaluation by a government institution or development-project owner. It is designed to prevent duplication, prove a real operational benefit and establish the controls needed before production.

LandDesk should not be presented as a replacement for the Ministry of Lands online services, NLC Digital Land Portal/LMIS, SLLAP Land Information System, official grievance mechanisms or OARG land-title processes. It should be evaluated only for a project workflow that an authorised user confirms is not adequately covered by an existing system.

## 2. Proposed product proposition

**LandDesk is a project-level assurance workspace for land access and development-induced resettlement.** It links project sites and impact references to accountable work, consultation follow-ups, RAP/LRP commitments, evidence and external-authority hand-offs.

Its distinguishing deliverable is an auditable view of:
- what each project committed to do;
- which person/team/institution is responsible;
- what evidence supports progress or completion;
- what is overdue or blocked;
- which external authority holds the next statutory action;
- what remains before the project team can recommend the next internal stage.

LandDesk does not decide land ownership, legal compensation, statutory approval or grievance outcomes.

## 3. Stakeholder and responsibility map

The first discovery session should confirm this map rather than assume all stakeholders are customers.

| Stakeholder | Why consult them | What must be confirmed |
|---|---|---|
| Project sponsor / implementation unit | Likely operational owner and source of project requirements | Project workflow, reporting obligations, budget, service owner, data controller and buyer |
| Ministry of Lands, Housing and Country Planning | Land administration and land-process counterpart | Which land records and decisions are authoritative; what operational references may be used; what current tools already exist |
| MoPED's relevant development-induced resettlement function | National resettlement policy and regulations stakeholder | Final regulations, roles, approved plans, reporting needs and institution-to-project hand-offs |
| National Land Commission | Statutory land administration and land information authority | Authoritative source identifiers, approved referrals and permitted data exchange |
| EPA and other relevant sector agencies | Environmental/social assessment and project approval interfaces | Existing systems, hand-offs, evidence requirements and timing |
| Roads, energy, mining, agriculture or other project-owning agencies | Project-specific land-access and resettlement operations | Current registers, existing software, reports, commitments and field processes |
| District/local authorities and community representatives | Local implementation and consultation reality | Accessibility, languages, community follow-up, safe feedback and records expectations |
| SLLAP Project Implementation Unit | Avoid conflict with SLLAP components and systems | Whether the proposed workflow overlaps SLLAP project management, LIS, GRM, monitoring or project reports |
| ICT, legal, procurement, records, audit and finance officials | Production and institutional controls | Hosting, data governance, procurement, audit, records retention, cost and support conditions |

## 4. Required discovery workshop

Do not start by demonstrating every feature or asking an institution to endorse the whole product. Begin with one current process and map it from start to finish.

Workshop agenda:
1. Name the project, process owner and accountable institution.
2. Draw the existing workflow, including paper forms, spreadsheets, emails, registers and current software.
3. Identify every record created and the institution that owns the authoritative record.
4. Identify steps repeated manually, lost hand-offs, missing evidence and untracked commitments.
5. Compare the workflow with Ministry, NLC, SLLAP, MoPED and project-specific tools.
6. Select one validated gap that can be improved without taking over an existing system.
7. Agree the smallest pilot data set, roles, outputs, reports and success measures.
8. Record decisions, objections, risks, owners and unresolved policy questions.

Deliverables from the workshop:
- as-is process map;
- current-systems and system-of-record map;
- duplication/gap assessment;
- target process map;
- approved pilot scope;
- responsibility and access matrix;
- data inventory and initial privacy risk assessment;
- acceptance measures and sign-off owners.

## 5. Recommended first pilot

**Pilot name:** Project Land-Access and Resettlement Commitment Assurance.

Choose one active or recently initiated development project with a willing sponsor and manageable data sensitivity. The organisation must select the project after discovery. Do not assume SLLAP or a Ministry directorate will be the first pilot.

### Included in the first pilot
- project register and team membership;
- project site references and affected-asset reference tracking;
- assigned work items and due dates;
- consultation and disclosure event log using aggregate participation data;
- RAP/LRP commitment milestones and follow-up;
- controlled supporting evidence;
- external land-record, valuation, approval and grievance-referral references, where approved;
- internal project-readiness checklist;
- audit history, search and authorised project export;
- dashboard for overdue actions, missing evidence and blocked external hand-offs.

### Explicitly excluded from the first pilot
- national land/title search, registration and cadastral mapping;
- public land-service applications already provided by an official channel;
- official survey, valuation or planning approval;
- legal entitlement or compensation calculations;
- payment collection, payment execution or reconciliation;
- new statutory grievance adjudication or storage of complaint narratives;
- NIN, biometrics, bank details or identifiable household census unless separately approved after a lawful-basis and privacy review;
- country-wide rollout or integration without written data-sharing authority.

## 6. Pilot stages and gates

### Gate A — discovery passed
The sponsor confirms a real unmet workflow, existing-system overlap has been checked, system-of-record owners are named and the pilot is worth evaluating.

### Gate B — governance approved
The organisation names the service owner, data controller, records custodian, legal reviewer, security contact and pilot users. Data fields, purpose, access roles, retention and hosting are approved.

### Gate C — configuration and training
LandDesk is configured only for the signed scope. Staff roles are tested with separate test accounts. Training material and operating instructions are approved. Synthetic data is used until the data controller authorises real information.

### Gate D — controlled pilot
The pilot runs on the approved project and approved data. Weekly issue reviews record user feedback, security/access exceptions, data quality and process delays. A manual fallback remains available.

### Gate E — acceptance decision
The sponsor reviews measured results, unresolved issues, security tests, data export, user acceptance and operating costs. The sponsor may accept, request changes, extend the test or reject the pilot. No production transition occurs automatically.

## 7. Acceptance criteria

A pilot should not be accepted just because users can log in. It should satisfy all relevant criteria:

**Workflow**
- Every pilot record belongs to one identified project.
- Each open action/commitment has an accountable owner or responsible institution, due date and status.
- Evidence can be related to the correct project, site, asset reference, consultation or commitment.
- External decisions remain references and cannot be represented as LandDesk legal decisions.
- Reports reflect agreed definitions and show reporting dates.

**Security and permissions**
- Project A users cannot list, read, edit or download Project B data.
- Project roles cannot exceed their approved permissions.
- Auditors are read-only.
- The platform maintainer has no default access to customer evidence.
- Privileged actions, role changes, evidence access and status changes are logged.
- Access is removed promptly when a user leaves the project.

**Records and accountability**
- No silent overwrite of a material decision or completion record.
- Corrections and reversals preserve who changed what, when and why.
- Every exported report identifies project, filters, reporting date and export time.
- A project can export all authorised records and evidence references in a documented format.
- The institution can recover records from a tested backup.

**Usability and operating model**
- Users can complete core tasks on an affordable Android phone and desktop.
- Users understand pending, overdue, blocked, referred and completed statuses.
- Low-bandwidth behaviour and accessibility issues are recorded and addressed.
- Users know the official system or authority to contact for legal land decisions and grievances.

## 8. Baseline and benefit measurements

Collect baseline figures for the selected workflow before the pilot. Agree the method and sample size with the sponsor.

| Measure | Baseline | Pilot result | Acceptance rule |
|---|---|---|---|
| Time to find a project record/evidence | To be measured | To be measured | Sponsor sets target |
| Time to prepare a periodic progress report | To be measured | To be measured | Sponsor sets target |
| Commitments with assigned owner and due date | To be measured | To be measured | Target agreed before pilot |
| Overdue commitments identified and escalated | To be measured | To be measured | Target agreed before pilot |
| Missing evidence identified before review | To be measured | To be measured | Trend and resolution reviewed |
| Consultation follow-ups with recorded owner | To be measured | To be measured | Target agreed before pilot |
| Repeated manual reporting effort | To be measured | To be measured | Sponsor validates reduction |
| Audit-trail completeness | To be measured | To be measured | No critical gaps accepted |

Do not promise a fixed percentage reduction in paperwork or processing time before a baseline is established. Do not call a record paperless until the records authority approves retirement of the paper original or duplicate register.

## 9. Production readiness checklist

Before real production use, obtain written approval for:

- service ownership, data ownership and processing responsibilities;
- legal basis and purpose for each data category;
- privacy impact assessment and user notices;
- applicable resettlement regulations and current approved SOPs;
- data classification, role matrix and separation of duties;
- government/project-approved hosting and data-location decision;
- MFA and privileged-user controls;
- encryption, key management, private object storage and malware scanning;
- independent security assessment and vulnerability remediation;
- database backup, restore test, RPO/RTO and disaster recovery;
- retention, archival, legal hold, correction, export and deletion;
- incident response and security notification;
- accessibility and low-bandwidth acceptance;
- integration agreements, API specifications and support ownership;
- training, support hours, escalation and service levels;
- source-code/licence, vendor exit, transition and data portability;
- signed pilot acceptance and budget/procurement approval.

The current GitHub Pages/Supabase free-plan setup is a prototype and must not host confidential government or project-affected-person production data.

## 10. Procurement and commercial approach

If a government or public project entity chooses to procure LandDesk, the procurement route must be determined by the procuring entity under the applicable Public Procurement Act, regulations and any mandatory donor rules. This plan does not imply a sole-source route or guarantee selection.

The proposal should separate:
- one-time discovery and setup;
- configuration/customisation;
- data migration and integration;
- training and change management;
- hosting and managed operations;
- annual support and maintenance;
- optional enhancements.

The contract should state that the institution owns its data, can export it without vendor approval, controls official records and can transition to another provider. It should define software licensing, source-code access or escrow, security responsibilities, hosting, service levels and exit support.

No statutory fee or compensation payment should pass through Koroma Leone Tech.

## 11. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Duplicates Ministry/NLC/SLLAP work | Mandatory discovery and system-of-record map; no feature build without confirmed gap |
| Regulatory rules change | Configurable workflow; legal review of final instruments; no hard-coded draft rules |
| Unclear agency ownership | Named sponsor, data controller and approval authority before pilot |
| Sensitive affected-person data exposed | Data minimisation, pseudonymous references, private storage, field-level permissions and privacy review |
| Staff reject an extra system | Co-design with frontline staff; integrate or export to existing tools; measure reduced effort |
| Unreliable connectivity | Start with responsive online operation; add offline capture only after secure conflict handling is designed |
| Vendor lock-in | Data portability, documented formats, API contracts, exit plan and source-code/licensing terms |
| Procurement or funding not secured | Treat as proposal; follow public/donor procurement rules; avoid unsupported production claims |

## 12. Immediate next actions

1. Freeze expansion into generic land services, national registry functions, GIS authority, payment and grievance adjudication.
2. Prepare a short demonstration using synthetic project data.
3. Request a discovery meeting through an appropriate official channel with the relevant project owner and land/resettlement stakeholders.
4. Ask for current process documents, existing software, required reports and named system owners.
5. Run the workshop and produce the process map and non-duplication decision.
6. Secure a signed pilot scope and data-governance approvals before handling real information.
7. Only then build the missing workflow features validated by the sponsor.

## 13. Official research anchors

- Ministry online services: https://molhcp.gov.sl/apply-for-services-online/
- Ministry portal: https://app.molhcp.gov.sl/
- NLC Digital Land Portal: https://www.nlc.gov.sl/digital-portal
- SLLAP: https://sllap.molhcp.gov.sl/
- SLLAP project components: https://sllap.molhcp.gov.sl/project-components/
- SLLAP grievance-redress resources: https://sllap.molhcp.gov.sl/grievance-redress/
- National Development-Induced Resettlement Act, 2023: https://sierralii.gov.sl/akn/sl/act/2023/20/eng@2023-06-08
- MoPED regulations initiative report: https://www.slena.gov.sl/post/moped-kicks-off-development-of-regulations-for-national-development-induced-resettlement
- NPPA Acts and Regulations: https://nppa.gov.sl/acts-and-regulations/

## Final position

LandDesk should earn a place by solving one verified project-delivery gap better than the current process, not by claiming to replace existing land systems. Institutional acceptance will come from proof of fit, clear legal boundaries, measured operational benefit, secure handling of records, and a procurement-ready operating model.
