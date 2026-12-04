# Salone OneStop — Pilot Workflow Test Plan

Use fictional test identities and files only. Do not upload real deeds, identity documents, NINs or sensitive land records without written institutional authorization.

## Applicant flow
1. Sign in as the test applicant.
2. Open **New case** and register one fictional request.
3. Confirm a case reference is generated and the request appears in **Case files** and **Document centre**.
4. Open the case and confirm the **Secure supporting documents** section is visible.
5. Upload a harmless sample PDF under 10 MB. Confirm the file is listed as Pending and the applicant can open it through a short-lived signed link.
6. Open **Notifications** and confirm a "Request received" alert is present.

## Staff flow
1. Sign in as a separate account with the Officer or Reviewer role in the same workspace.
2. Confirm the case is visible and the uploaded file can be opened.
3. Verify the document. Confirm review identity, time and the action appear in the case activity history.
4. Confirm the applicant receives an in-app document verification notification.
5. Repeat with a second dummy file and reject it with a reason. Confirm the applicant's notification and the review reason.
6. Change the case status and confirm the applicant receives an in-app status alert.

## Isolation and least privilege
1. A second applicant must not see the first applicant's case or documents.
2. A member of another workspace must not see the first workspace's cases or files.
3. An Auditor may read permitted records but must not upload, verify or reject documents.
4. Anonymous users must not list, upload or download private Storage objects.
5. A user must not mark another user's notifications as read or read another user's notifications.
6. A Reviewer role in one workspace must not unlock upload/review controls in another workspace.

## Recovery rehearsal
1. Export the database and private Storage objects separately.
2. Encrypt the exports and store them in an approved off-project location.
3. Restore both into an isolated test environment.
4. Compare row/object counts and checksums; verify case access, document retrieval, audit events and notification records.
5. Record actual RPO/RTO and obtain the authorised data owner's approval.

## Current limitations
- No real end-to-end upload has been performed by a signed-in browser user.
- No second applicant or second workspace has been available for a live isolation test.
- Outbound email is not configured; only in-app notifications are deployed.
- The Supabase Free plan does not provide automatic database backups. Backup and restore remain manual until an approved off-site service and process are configured.
