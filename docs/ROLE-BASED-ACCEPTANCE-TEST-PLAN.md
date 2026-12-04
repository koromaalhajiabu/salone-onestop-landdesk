# Role-Based Pilot Acceptance Test Plan

Assessment environment: Salone OneStop Land Services pilot  
Test data: fictional accounts and harmless dummy files only  
Execution status: **Not run** until an authorized tester performs and records each scenario in the application.

## Safety and preparation

Use dedicated fictional test accounts for each role. Do not use real applicant records, National Identification Numbers, deeds, title records, actual parcel details, passwords, recovery codes or real customer documents. Use non-sensitive dummy PDFs and fictional case details. Keep a separate browser profile or private session for each account so that one user's session is not accidentally reused.

Before testing, confirm that all accounts are test identities, record which workspace is under test, and ensure the workspace contains no real service records. Do not weaken RLS, grant extra access, or change a user's role just to make a test pass. When testing revocation, refresh the session after membership is removed.

The Pilot Acceptance & Testing Centre stores manually entered evidence. It does not run the browser tests or validate a screenshot. Record only a short non-sensitive evidence reference, such as an internal test note ID or GitHub issue. Never upload evidence containing personal or land-record data.

## Acceptance scenarios

### 1. Applicant record isolation

**Roles:** Applicant A and Applicant B.  
**Expected:** Applicant A can list and open A's own fictional case. Applicant B cannot see that case in the list and cannot read it by its known record ID.  
**Procedure:** Create the case as Applicant A. Sign in as Applicant B and test both the normal list and a direct record lookup using the test record ID.

### 2. Private document and signed-link isolation

**Roles:** Applicant A and Applicant B.  
**Expected:** Applicant B cannot read Applicant A's document metadata, download A's private Storage object or obtain a valid signed URL for A's file.  
**Procedure:** Upload a harmless dummy PDF to Applicant A's case. Test metadata access and a fresh signed-URL request while signed in as Applicant B.

### 3. Unassigned staff access is denied

**Roles:** Unassigned Officer or Reviewer.  
**Expected:** A staff member who is not assigned to the case cannot read it or perform case review actions.  
**Procedure:** Keep the account unassigned and attempt to open the known fictional case and perform a permitted review action.

### 4. Assigned Officer access works within scope

**Roles:** Assigned Officer.  
**Expected:** The Officer can access the assigned case and perform permitted review actions, but cannot use the assignment to access unrelated cases.  
**Procedure:** Assign one fictional case to the Officer. Confirm it is visible, test a permitted review action, and verify an unrelated unassigned case remains unavailable.

### 5. Auditor is read-only

**Roles:** Auditor.  
**Expected:** The Auditor can read permitted workspace records and audit history but cannot update case status, upload or review documents, assign cases or record decisions.  
**Procedure:** Verify the permitted read views, then attempt each prohibited write action and record the exact observed outcome.

### 6. Supervisor approval separation of duties

**Roles:** Officer/Reviewer and Owner/Admin.  
**Expected:** The user who submitted a recommendation cannot record the decision on that recommendation. A separate authorized Owner/Admin can record the decision.  
**Procedure:** Submit a recommendation as an Officer or Reviewer. Attempt a decision using that same account, then repeat with a distinct Owner/Admin account.

### 7. Platform Super Admin boundary

**Roles:** Platform Super Admin without workspace membership.  
**Expected:** Platform status alone does not grant access to applicant case contents or private document metadata in a workspace where the account has no membership.  
**Procedure:** Attempt to open a fictional case and its document metadata by known IDs without adding the account to the workspace.

### 8. Notification ownership

**Roles:** Applicant A and Applicant B.  
**Expected:** Each applicant can list and mark as read only notifications addressed to that same authenticated user.  
**Procedure:** Generate one fictional notification for each account and test cross-account listing, opening and mark-as-read operations.

### 9. Session and signed-link lifecycle

**Roles:** Applicant and workspace administrator.  
**Expected:** Logout removes access to protected views; expired signed links stop working; revoked membership no longer grants workspace access after the session is refreshed.  
**Procedure:** Test sign-out, a short-lived signed URL after expiry and workspace membership revocation followed by a session refresh.

### 10. Workspace boundary isolation

**Roles:** Owner/Admin in Workspace A and Workspace B.  
**Expected:** Workspace managers can access only records and test evidence for workspaces where they have an authorized membership, except where separate platform-level authority explicitly permits platform administration.  
**Procedure:** Use two fictional workspaces and separate test accounts. Try to read a case and acceptance evidence from the other workspace using known IDs.

## Evidence recording

For each test, save the scenario and workspace, the roles tested and a non-identifying test account label (for example APPLICANT-A), outcome (Passed, Failed or Blocked), actual result observed, optional non-sensitive evidence reference and short notes. Do not save account passwords, recovery codes, identity numbers, deed references or applicant information.

The application records the authenticated tester and database timestamp. Results are append-only; record a new run to supersede an earlier outcome. A failed or blocked result must remain visible and should not be changed to Passed without a new successful run.

## Acceptance completion criteria

All ten scenarios must have a latest Passed result, with reproducible actual-result descriptions, before the pilot can be described as having completed role-based acceptance testing. Any Failed or Blocked result must be investigated and retested. This is an internal pilot acceptance record only; it is not an independent penetration test, legal/security certification, formal Government acceptance or authority to process real land records.
