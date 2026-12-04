# Government Deployment Readiness — Salone OneStop Land Services

## Purpose

This document defines the work required to move the current Salone OneStop land-service workflow prototype toward an institutionally governed government deployment. It is not a claim of government approval, legal authority, security certification or operational readiness.

## 1. Institutional operating model

Before any public launch, the Government of Sierra Leone institution responsible for each service must approve:
- the service owner and accountable senior official;
- the statutory authority for the service and the decisions that can be made through the system;
- the data controller, data steward, privacy contact and records manager;
- the permitted user groups, delegated authorities and separation of duties;
- the official service catalogue, service standards, fees (if any) and escalation routes;
- the hosting, procurement, support, maintenance, audit and exit arrangements.

Koroma Leone Tech is the software developer in the current proposal. The Government must decide who will own and operate a production service, its data and its official domain.

## 2. Legal authority and land-administration boundaries

The current application manages administrative case workflows. It is not a cadastral system, land-title register, survey approval system, ownership-search database or dispute-resolution authority. No user interface or generated reference number should be represented as proof of title, ownership, registration, survey approval or government clearance.

For each future service, the responsible agency must map the workflow to its legal mandate, define who can approve each step, and establish how a system record relates to the official paper or statutory record. Official determinations must remain with the legally competent authority.

## 3. Personal information and records governance

Before real data is processed:
- complete a data inventory, privacy impact assessment and access matrix;
- document the legal basis and purpose for each field;
- minimize collection and prevent collection of identity numbers or sensitive documents where not necessary;
- define retention, archive, correction, disclosure, export and deletion policies;
- establish consent/notice language and a route for data-subject requests;
- approve the location of data hosting and the conditions for vendor/support access;
- define how records are transferred, exported or deleted when a contract ends.

The current application does not store uploaded deeds, identity images or survey plans. Do not add document uploads until private storage policies, malware scanning, encryption, access logging, retention and consent are implemented and reviewed.

## 4. Security and operational assurance

The current implementation includes Supabase Auth, row-level security, role-based workspaces, platform-role checks and platform access audit events. This is a foundation, not a completed government security assessment.

Required before go-live:
- independent penetration testing and an OWASP ASVS 5.0.0-based verification;
- multi-factor authentication and strong account recovery for privileged users;
- vulnerability/dependency management and a release approval process;
- central security logging, alerting and incident response;
- backup, restoration, disaster recovery and continuity exercises;
- load, resilience and failover testing;
- defined RPO, RTO, availability objectives and support hours;
- a government-approved hosting and data-residency decision.

The Supabase Security Advisor has previously reported leaked-password protection disabled on the current project. Review the available plan and Auth settings, and document compensating controls or upgrade before public production use.

## 5. Accessibility and inclusive service design

The target is WCAG 2.2 Level AA. The interface has received basic keyboard-focus, responsive layout, form-size and reduced-motion improvements, but has not undergone an independent accessibility audit.

Validation must include keyboard-only operation, screen readers, colour contrast, zoom/reflow, visible focus, error identification, touch-target size, plain language and testing with users with disabilities. Conduct testing on low-cost Android devices, small screens and constrained network connections. Validate translations with fluent local reviewers before enabling additional languages.

## 6. Interoperability and service integrations

Potential integrations such as national identity verification, statutory land records, GIS/cadastral data, payment providers, SMS and USSD are not connected in the current build.

Each integration requires:
- a written data-sharing or service agreement;
- an approved purpose, minimum data set and legal basis;
- versioned API specifications and secure server-side credentials;
- authentication, authorization, request signing, replay protection and audit;
- sandbox testing, reconciliation, error handling and support ownership;
- an agreed process when an upstream agency or provider is unavailable.

Never ask users to enter mobile-money PINs or OTPs into Salone OneStop. Official fees must be kept distinct from software/vendor charges and must only be collected through an authorized mechanism.

## 7. Offline service continuity

The current service worker caches the application shell so the interface can load more reliably. Database-backed authentication, case submissions, status changes and audit queries still require network access. The product is not yet a fully offline-first transaction system.

A future offline module must include encrypted local storage, device/user binding, queued operation IDs, conflict resolution, expiry, secure logout/wipe, duplicate prevention and a verifiable synchronization/audit process. Offline records must never appear as officially received until the server has acknowledged them.

## 8. Standards and verification targets

The accessibility reference is [W3C WCAG 2.2](https://www.w3.org/TR/WCAG22/). The security verification baseline is [OWASP ASVS 5.0.0](https://asvs.owasp.org/). These are selected as targets for testing, not claims of completed conformance.

| Area | Target | Current position |
|---|---|---|
| Accessibility | WCAG 2.2 Level AA | Design target; independent audit outstanding |
| Application security | OWASP ASVS 5.0.0 verification baseline | Selected as a review baseline; verification outstanding |
| Data protection | Applicable Sierra Leone legal and institutional requirements | Legal review and data-protection impact assessment outstanding |
| Records management | Approved government retention, archive and audit policy | Policy and implementation outstanding |
| Interoperability | Documented, versioned and secure APIs | External integrations not implemented |
| Continuity | Government-approved backup, RPO/RTO and recovery exercises | Not yet established |

Conformance to these targets must not be claimed until evidence is recorded and independently reviewed.

## 9. Pilot approach

A safe pilot should begin with fictional or appropriately minimized test data and a named institution. Agree the service scope, roles, training, support, security review and acceptance measures before opening access.

Measure baseline and pilot outcomes such as retrieval time, incomplete submissions, time in each status, overdue requests, duplicate records, report-preparation time and repeat visits. Publish only verified results.

## 10. Go-live approval gate

A public launch should require written approval from the responsible institution covering legal authority, service scope, data protection, hosting, accessibility, security, integrations, operational support, records retention, continuity and public communications. Until that approval exists, the application must continue to identify itself as a proposal/prototype and must not be presented as an official Government of Sierra Leone service.
