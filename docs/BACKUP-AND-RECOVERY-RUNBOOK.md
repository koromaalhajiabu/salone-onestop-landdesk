# Salone OneStop — Backup and Recovery Runbook

Status: manual operating procedure. It is not an automated backup service or evidence that a restore drill has passed.

## Current service-plan position

The LandDesk project is on the Supabase Free plan. Supabase's current documentation states that Free projects do not receive automatic daily database backups or point-in-time recovery. Free-tier projects should regularly export their data using the Supabase CLI and keep off-site backups. Database backups do not include Storage object contents. See the [Supabase database backup guide](https://supabase.com/docs/guides/platform/backups) and [Free-plan backup FAQ](https://supabase.com/kb/faqs/platform/free-plan-backups).

## Scope

The database and the private `land-service-documents` Storage bucket are separate backup domains. A PostgreSQL dump does not contain the binary contents of uploaded documents. A complete recovery plan must protect both, plus the application source and configuration.

## Before real records are accepted

- Obtain written institutional authorization and name the data controller, records owner and recovery approver.
- Approve retention, deletion, legal hold, incident response, encryption, backup custody and restoration procedures.
- Define recovery point objective (RPO) and recovery time objective (RTO) with the institution.
- Select an institution-approved off-project backup destination. Do not use this public GitHub repository or its Actions artifacts for personal data or land documents.
- Restrict backup credentials to named custodians and store them in an approved secrets manager.

## Manual database export

Use a trusted computer with the current Supabase CLI, PostgreSQL tools and Docker installed. Obtain the database connection string from the Supabase Dashboard's **Connect** panel. Use a secure environment variable; never paste the database password into chat, source code, a Git commit or a shared screenshot.

Example commands from the current Supabase CLI backup guide:

```bash
export SUPABASE_DB_URL='postgresql://postgres:<PASSWORD>@db.<PROJECT-REF>.supabase.co:5432/postgres'

supabase db dump --remote="$SUPABASE_DB_URL" -f roles.sql --role-only
supabase db dump --remote="$SUPABASE_DB_URL" -f schema.sql
supabase db dump --remote="$SUPABASE_DB_URL" -f data.sql --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"
```

Replace the placeholder with the private connection string from the Dashboard. Keep the export files in a protected local directory, encrypt them before transfer, and verify that all expected files were created. Do not commit the files.

## Manual Storage object export

- Export all objects in the private `land-service-documents` bucket separately using the Supabase Storage dashboard or an approved S3-compatible client.
- Preserve each exact object path, including organization, application and uploader folders.
- Keep a manifest of object path, byte size, MIME type and cryptographic checksum.
- Encrypt the object archive and transfer it to the approved off-project destination.
- Confirm that the destination has adequate access controls, retention and recovery guarantees.

A database-only export is incomplete because the actual document binaries are stored separately from their metadata.

## Recovery rehearsal

1. Restore the database to an isolated, authorised test project. Do not overwrite a live project to conduct a rehearsal.
2. Recreate the private Storage bucket with its MIME and file-size restrictions.
3. Restore Storage objects using the original object paths.
4. Verify application-document metadata points to restored objects; compare row counts, object counts and checksums.
5. Test sign-in, workspace isolation, applicant access, staff review, audit history, notifications and signed-link expiry.
6. Record actual restore duration and the data-loss window; compare these with the approved RTO/RPO.
7. Obtain sign-off from the institutional data owner before any production recovery.


## Operating cadence and evidence

While the pilot uses fictional data, take a manual database export at least weekly and before each schema release. Export the private Storage objects separately on the same cadence. Before and after a schema change, record the migration identifiers and verify that the export set is complete. These are operating instructions, not scheduled jobs.

Use an encrypted, institution-approved off-site destination. Keep a separate, access-controlled manifest containing each Storage object's exact path, size, MIME type and SHA-256 checksum. Never place database exports, Storage archives, real applicant information or credentials in this GitHub repository or a public Actions artifact.

At least quarterly, and before the first approved real-data pilot, perform a full restore rehearsal in an isolated local Supabase stack or an institution-approved test project. Restore both the database and Storage objects, then compare row/object counts and checksums and test sign-in, applicant isolation, staff roles, audit history and signed-link expiry. Record the observed RPO/RTO; do not infer them from the export schedule.

### Backup evidence record

| Field | Record |
|---|---|
| Export date/time (UTC) | |
| Operator / approver | |
| Database export filenames and sizes | |
| Storage object count / total bytes | |
| Manifest and checksum result | |
| Encrypted off-site destination reference | |
| Restore test date / environment | |
| Observed restore duration / data-loss window | |
| Sign-off / unresolved issues | |

Current status for this pilot: manual procedure documented; automated backups are not configured; no end-to-end restore rehearsal has yet been evidenced.

## Recovery record

For every export and restore, record: date/time (UTC), operator, project reference, export method, database file names/sizes, object count/total bytes, checksum results, encrypted destination, restore-test result, measured duration and approver.

## Incident response

Preserve logs and relevant audit records, restrict compromised accounts, rotate exposed credentials, notify the designated institutional authority under the approved incident plan, and document scope, decisions and remediation. Do not silently delete evidence.

## Limitations

This runbook is not an automated backup implementation, a disaster-recovery guarantee or a substitute for a Government-approved records-management policy. The Free-plan limitation is an explicit pre-pilot risk. If automated backups and a defined retention window are required, the institution must approve a paid backup arrangement or an external encrypted backup service and its associated costs.
