# Security and pilot checklist

## Before real data

- [ ] Confirm the contracting organization is authorized to process each category of client and land-service information.
- [ ] Complete a data map: purpose, lawful basis/consent, data fields, users, retention period, deletion and disclosure rules.
- [ ] Obtain written approval from the data owner before importing paper registers or scanned files.
- [ ] Do not collect NIN, full ID images, bank details, mobile-money PINs, OTPs or full title documents in the current build.
- [ ] Confirm who owns the Supabase project, who can access it, who pays for it and how backups/export will be handled.
- [ ] Enable MFA for administrator accounts; restrict dashboard access to named maintainers.
- [ ] Review the Supabase Security Advisor and ensure all exposed tables have RLS enabled.
- [ ] Ensure only publishable keys are present in client code; search the repository for service-role/secret keys before publishing.
- [ ] Confirm Supabase Data API exposure settings; RLS policies do not replace schema/table grants.
- [ ] Verify Auth site URL and exact GitHub Pages redirect URL.
- [ ] Establish an incident contact, breach escalation process, support hours and data restoration procedure.

## Required role tests

1. Citizen A creates an account and submits a case.
2. Citizen A can read that case and its event history.
3. Citizen B cannot read Citizen A's case or event history.
4. Citizen B cannot update the status of Citizen A's case.
5. A user without organization membership cannot open the Officer Desk or read organization case files.
6. An `officer` member can read and update cases for their organization only.
7. An `auditor` can read case files and audit events but cannot update cases.
8. A citizen cannot insert an `application_events` row directly or delete a case.
9. An inactive service cannot be used to submit a new case.
10. Unauthenticated visitors cannot read case records or profiles.

## Pilot acceptance measures

Record a baseline before the pilot, then compare after 30 days:

- Median time to retrieve a file.
- Number and percentage of files with missing checklist items.
- Number of overdue cases and average days in each status.
- Staff time spent preparing weekly reports.
- Duplicate file references discovered.
- Client enquiries requiring an in-person visit just to learn a status.

Do not claim a reduction until it is measured from the pilot data.
