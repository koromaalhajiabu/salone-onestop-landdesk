# Salone OneStop — Backup and Recovery Runbook

Status: operating procedure for controlled pilot planning; not evidence of an automated backup service.

## Scope
The database and private Storage objects are separate backup domains. A database dump does not contain the binary contents of the `land-service-documents` bucket.

## Before real records are accepted
- Obtain written institutional authorization and name the data controller, records owner and recovery approver.
- Approve retention, deletion, legal hold, incident response, encryption, backup custody and restoration procedures.
- Define recovery point objective (RPO) and recovery time objective (RTO) with the institution.

## Backup procedure
1. Use the supported Supabase database export/backup method available on the subscribed plan. The current Free plan must not be assumed to include scheduled backups or point-in-time recovery.
2. Separately export all objects from the private Storage bucket, preserving exact object paths.
3. Encrypt both exports before transfer to an approved off-project location. Never commit backups, personal data or document files to the public GitHub repository.
4. Record timestamp, operator, source project, database export size, object count, checksums, destination and verification result.
5. Restrict restore credentials and backup access to named custodians; keep an access log.

## Recovery rehearsal
1. Restore the database to an isolated, authorised test project.
2. Restore Storage objects to a private bucket using the original paths.
3. Verify document metadata points to existing objects; verify counts and checksums.
4. Test sign-in, workspace isolation, applicant access, staff review, audit history and signed-link expiry.
5. Record actual restore duration and data-loss window; compare against approved RTO/RPO.
6. Obtain sign-off from the institutional data owner before any production recovery.

## Incident response
Preserve logs and relevant audit records, restrict compromised accounts, rotate exposed credentials, notify the designated institutional authority under the approved incident plan, and document scope, decisions and remediation. Do not silently delete evidence.

## Limitations
This runbook is not an automated backup implementation, a disaster-recovery guarantee or a substitute for a Government-approved records-management policy.
