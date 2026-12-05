# Sierra Leone land-sector systems landscape and LandDesk boundaries

**Prepared:** 5 December 2026  
**Purpose:** Internal product architecture and non-duplication reference  
**Status:** Public-source desk review; must be confirmed with the institutions during discovery.

## 1. Why this map exists

The Ministry of Lands, Housing and Country Planning and other institutions already publish land services and programmes. LandDesk must be designed around the current institutional environment, not around an assumption that all workflows are paper-based or that no digital tools exist.

This document is a system-boundary map, not a recommendation to build every Ministry directorate into LandDesk.

## 2. Publicly visible systems and their boundaries

### Ministry of Lands online services

The Ministry's public website lists online routes for land lease, freehold, building permit and regularisation, and links to applications and SOPs. The linked application portal advertises land-service applications and status tracking. A public unauthenticated review of the application host exposes a login screen; it does not independently verify the complete authenticated workflow, production service levels or back-office integration.

**LandDesk rule:** Do not rebuild these application types or payments. Where a project workflow needs to refer to one, store the official service name, authorised reference number, source institution, date and a permitted link. The Ministry remains authoritative.

### National Land Commission Digital Land Portal / LMIS

The NLC's Digital Land Portal describes future land searches, registration applications, secure payments and interactive cadastral maps. The page labels the portal "Under Development — Pilot Phase Coming Soon".

**LandDesk rule:** Never build title search, land registration, cadastral maps, statutory land payments or a substitute land record. Confirm NLC API/reference options with the Commission.

### Sierra Leone Land Administration Project

SLLAP's official project site describes institutional development and legal reform, an integrated Land Information System, recording and registration of land-tenure rights and project management. Its website also exposes project monitoring/results resources and grievance-redress links, including a published 2023 GRM manual PDF.

Public descriptions prove the programme scope and published resources; they do not establish which components are fully deployed, what internal software is in production or whether all SLLAP tools are connected.

**LandDesk rule:** SLLAP is a critical non-duplication checkpoint. Do not build a parallel LIS, land-tenure registration tool, SLLAP project-management platform, M&E dashboard or GRM. Ask the SLLAP Project Implementation Unit which systems and deliverables are already in place. LandDesk may be considered for a different project or an expressly approved gap, integration or extension only.

### Office of the Administrator and Registrar General

The Ministry's public online-services page describes a link for freehold/title-registration services and references OARG. The exact current transfer of each land-registration process and authoritative record must be confirmed with the Ministry and OARG.

**LandDesk rule:** Do not maintain a title register or present a project reference as proof of title. Hold a verified official reference only when authorised.

### National Development-Induced Resettlement framework

The National Development-Induced Resettlement Act, 2023 provides a statutory framework. In September 2026, the Sierra Leone News Agency reported that MoPED had initiated work on implementing regulations, with the process involving the Lands Ministry and other agencies. The report described coordination around identification of affected people, consultation, compensation and livelihood restoration.

**LandDesk rule:** Configure project workflows only against final regulations and approved SOPs after legal review. Keep legal approvals and entitlement determinations with the competent authority. The product can track actions and evidence; it cannot create legal authority.

### Project grievance channels

SLLAP publishes grievance-redress resources and a project-specific mechanism. Individual projects may also have their own lender, project or statutory grievance channels.

**LandDesk rule:** Do not create one more grievance platform. Store referral metadata only if the owner of the mechanism authorises it. The narrative, identity data, investigation and decision remain in the approved mechanism.

## 3. LandDesk's selected lane

LandDesk is a project-level land-access and resettlement assurance workspace. It is intended to connect the operational records that are often scattered across a project's own work plans and evidence folders:

- project sites and project-generated impact references;
- assigned work and responsible parties;
- consultation/disclosure events and follow-up actions;
- RAP/LRP commitments, milestones and evidence;
- external survey, valuation, land-record and approval references;
- permitted grievance-referral references;
- project readiness checks, exception lists and management reports.

The current application already implements the project register, project team, work items, project sites, affected-asset references, consultation events, RAP/LRP commitments, private evidence and activity history. It does not yet implement all future readiness-gate and inter-agency hand-off requirements.

## 4. Source-of-truth rules

| Record or decision | Authoritative owner | LandDesk behaviour |
|---|---|---|
| Title and registered land interest | Legally competent registry/authority as confirmed by Government | Store official reference/link only |
| Cadastral boundary or certified survey plan | Authorised survey/cadastral custodian | Store external plan reference and evidence of hand-off; no authoritative geometry |
| Planning/building permit | Legally designated planning authority | Record the official permit reference if relevant to a project |
| Statutory valuation or compensation entitlement | Competent authorised valuer/authority under applicable rules | Record reference and approved status only; do not calculate amount or entitlement |
| Statutory resettlement approval | Authority designated under final Act/regulations and approved SOPs | Record decision reference and date; do not approve |
| Grievance investigation and outcome | Approved statutory or project grievance mechanism | Store authorised referral key and follow-up state only |
| Project task/commitment and its operational evidence | Project owner/implementation unit | LandDesk may be the operational record for the selected pilot, subject to agreement |
| Project site/impact reference | Project owner, with survey/valuation references from authorised bodies | LandDesk may manage a non-authoritative project reference |
| Project consultation follow-up | Responsible project/community engagement team | LandDesk may track event, aggregate participation, actions and evidence subject to safeguards |

## 5. Integration rules

- Written authority and an approved purpose are required before connecting to another institution.
- Prefer documented APIs, approved links and controlled exports/imports.
- Use least-privilege service accounts; never embed secret credentials in the browser.
- Store source institution, external record identifier, reference date and last verification/synchronisation.
- Keep reconciliation logs for imports/exports and rejected records.
- Never scrape a restricted portal or bypass an access control.
- Label external information as authoritative, reference-only, unverified or stale.
- Do not imply a successful integration until an institution has tested and signed it off.

## 6. Product exclusions

Do not build these as LandDesk's core product: citizen land-title portal, national land registry, cadastral GIS, official survey certification, statutory land payments, general Ministry ERP, national grievance portal, or a duplicate SLLAP information/project/GRM system.

A new feature must pass a written "existing-system check": who owns the function today, what software/process is used, what gap remains, whether an integration can solve it, and who has authority to approve LandDesk for that gap.

## 7. Research references

- Ministry service links: https://molhcp.gov.sl/apply-for-services-online/
- Ministry online portal: https://app.molhcp.gov.sl/
- Ministry applications and SOPs: https://molhcp.gov.sl/forms-sops/
- NLC Digital Land Portal: https://www.nlc.gov.sl/digital-portal
- SLLAP project website: https://sllap.molhcp.gov.sl/
- SLLAP project components: https://sllap.molhcp.gov.sl/project-components/
- SLLAP LIS component: https://sllap.molhcp.gov.sl/2-land-information-system-development/
- SLLAP grievance-redress resources: https://sllap.molhcp.gov.sl/grievance-redress/
- National Development-Induced Resettlement Act, 2023: https://sierralii.gov.sl/akn/sl/act/2023/20/eng@2023-06-08
- MoPED resettlement regulations initiative report, September 2026: https://www.slena.gov.sl/post/moped-kicks-off-development-of-regulations-for-national-development-induced-resettlement
- NPPA legislation: https://nppa.gov.sl/acts-and-regulations/

## 8. Conclusion

LandDesk must complement the existing land-sector architecture. Its defensible focus is the project-level coordination and assurance of land access and resettlement commitments, provided discovery confirms that the chosen project workflow is not already adequately served by Ministry, NLC, SLLAP or project-specific systems.
