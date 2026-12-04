# Government Management Dashboard

The dashboard is part of the Salone OneStop Land Services pilot.

## Reporting areas
- Service-delivery totals, current outcomes, active workload and internal overdue targets.
- District-level request volumes and completion counts.
- Department/service-unit reporting through the `service_catalog.department_name` mapping.
- Monthly intake and completion trends, plus median recorded processing time where completion events exist.
- Executive summary, filtered CSV export and browser print-to-PDF.

## Access and data scope
The dashboard is available to authenticated workspace Owners, Administrators and Auditors. Queries are scoped to the selected workspace and remain subject to the existing application and event row-level security policies. Reporting queries do not retrieve applicant names, phone numbers, deeds or uploaded document contents.

Workspace Owners and Administrators can assign an approved department/service unit to each active service in the dashboard mapping panel. This uses a restricted update policy on `service_catalog`; it does not create Government departments or infer institutional responsibility. Unmapped services are reported as “Department not assigned”.

## Metric definitions
- Completion rate = currently Completed requests divided by requests received in the selected reporting scope.
- Active workload = Submitted, Under review, In progress and Waiting for documents.
- Overdue target = an active request with a due date earlier than the current time. Target dates are internal planning estimates, not statutory deadlines.
- Median processing time = median elapsed days from case creation to a recorded `application_events` transition to Completed. Cases without a completion event are excluded.
- Monthly trend compares request creation month with the month of the recorded Completed transition.

## Limitations
This dashboard is not an official Government of Sierra Leone reporting system. It reports only records visible to the signed-in workspace account. It does not establish Government-wide coverage, statutory compliance, legal title or ownership outcomes. Department-level reporting is incomplete until approved department mappings are configured. The pilot currently has a small dataset, so trend and performance measures should not be interpreted as representative Government statistics.

## Deployment
Migration: `20261204190000_add_service_department_mapping.sql`
