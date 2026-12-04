# Supervisor approval and decision workflow

## Workflow

1. An assigned Officer or Reviewer opens a case and submits a recommendation: approve, decline, request information, or further review.
2. The recommendation stores its rationale, proposed conditions, author and timestamp. Workspace Owners and Administrators receive an in-app alert.
3. A different workspace Owner or Administrator records the supervisor decision. The database rejects self-approval and duplicate decisions for the same recommendation.
4. The case status is updated, an immutable decision record and activity event are created, and the applicant receives an in-app notification.
5. Applicants and authorised staff can read the decision record. The letter can be printed or saved as PDF from the browser.

## Permissions

- Assigned Officer/Reviewer: submit a recommendation for their assigned case.
- Workspace Owner/Administrator: review recommendations and record a decision, but cannot approve their own recommendation.
- Auditor: read recommendation and decision history.
- Applicant: read only the decision record for their own case.
- Officers/Reviewers cannot directly mark a case Completed or Declined; those final statuses are set by the supervisor decision function.

The workflow functions are implemented in the non-exposed private schema. Public API wrappers run as invokers and call the permission-checking private functions.

## Decision letters

The browser creates a print-formatted decision letter that can be saved as PDF using the device print dialog. It includes a unique decision reference, applicant and case details, the decision text, conditions, recording supervisor and timestamp. The letter prominently states that it is a Koroma Leone Tech pilot record and is not an official Government instrument or statutory land decision.

No government letterhead, official seal, authorised signatory credentials or legal effect are implied. These require formal institutional approval.

## Validation still required

- Provision two distinct accounts: one assigned Officer/Reviewer and one workspace Owner/Administrator.
- Test recommendation submission and ensure the supervisor receives an in-app alert.
- Verify the recommending account is blocked from recording its own decision.
- Verify another Owner/Administrator can record the decision and the applicant can read it.
- Confirm Officers/Reviewers cannot directly set Completed or Declined.
- Test print-to-PDF on Android and desktop browsers.
- Test returned-for-review and information-required paths with authorised users.

Email/SMS delivery is not included. The workflow is a prototype and requires institutional approval, legal review and independent security testing before operational use.
