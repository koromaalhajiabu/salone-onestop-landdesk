# Salone OneStop — Notification and Email Setup

Status: automatic in-app notifications are deployed. Outbound email is not configured or active.

## In-app notifications

The application generates private notifications when:
- an applicant submits a service request;
- an authorised staff member changes the request status;
- an applicant or staff member uploads a supporting document (workspace staff are notified, except the uploader);
- an authorised staff member verifies or rejects a supporting document (the applicant is notified).

Each user can read and mark only their own notifications. The database generates alerts from workflow triggers; the browser does not decide who receives them.

## Email notification activation requirements

Email must remain disabled until the institution approves the notification wording, sender identity, recipient rules and privacy notice. Before activation:

1. Register and verify an approved sending domain with the chosen email provider.
2. Configure the provider's API key as a Supabase Edge Function secret. Never put it in `config.js`, browser JavaScript, GitHub Pages or a public repository.
3. Configure a verified sender address and approved reply-to address.
4. Add a server-side notification dispatcher that validates the initiating user's access to the case and sends only the minimal status message.
5. Keep document contents, identity numbers, deed details and signed Storage URLs out of email messages.
6. Test delivery, failures, retries, duplicate suppression, bounced addresses and opt-out rules using fictional accounts.
7. Obtain institutional approval before enabling any real applicant email notifications.

The current project has no Edge Functions deployed and has no confirmed email-provider secret or verified sender domain. Therefore, no email is sent by this build. The notifications page explicitly reports this state.

## Suggested email content

Use a short message such as: "Your Salone OneStop request LD-XXXXXX has a status update. Sign in to the secure portal to view the current status." Do not include sensitive case details or attachments.
