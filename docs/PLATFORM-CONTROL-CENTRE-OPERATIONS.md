# LandDesk — Platform Control Centre Operations

**Audience:** Platform Super Admin only  
**Location:** Developer Panel → Platform Control  
**Implementation status:** Controls deployed to the current demonstration environment. Account changes require a verified TOTP authenticator and AAL2 session.

## 1. Control types

### System-wide mode

The system-wide selector provides three modes:

| Mode | What ordinary users can do | Platform Super Admin |
|---|---|---|
| Active | Read and change records according to their existing role | Full recovery and administrative access |
| Read-only | View records they are already authorised to view. Create, update, delete, upload and other data writes are blocked by database policies and write guards. | Full recovery and administrative access |
| Frozen | Operational application data is hidden from ordinary users; the app signs those users out when its access-state check runs. API reads and writes are also blocked by database gates. | Retains access to restore service and inspect control history |

Frozen mode does not shut down GitHub Pages or pause the Supabase project. It places the application's database/API access into a denied state for ordinary accounts. A stateless access token already issued to a user may remain cryptographically valid until its expiry, but the database control policies deny application data access while the freeze is active.

### Workspace suspension

Select one workspace and use Suspend workspace or Restore workspace.

- A suspended workspace is hidden from its ordinary members.
- Its application and project records are unavailable through the normal workspace policies.
- Supporting document access is also restricted for that workspace.
- Other active workspaces continue operating normally.
- Workspace memberships and historical records are retained. Restoring the workspace re-enables its previously assigned users and roles.

A workspace suspension does not suspend the affected users' access to other workspaces.

### Personnel suspension

Enter a registered account email, choose Suspend account or Restore account and provide a reason.

Suspension:
- Marks the account as suspended in the database access-control table.
- Immediately blocks that account from normal application data through the RLS access gate.
- Calls the server-side `platform-user-access` Edge Function to apply a Supabase Auth ban. This prevents new sign-ins and refreshes while the ban is in place.
- Retains the account, workspace memberships and records.

Restoration clears the database suspension and asks Supabase Auth to remove the ban. The interface reports a warning if the Auth update fails so the operator can investigate the partial result.

An already-issued access token may remain valid until its expiry. The database suspension remains the decisive application-data control during that period.

The user control will not suspend the current Platform Super Admin or any Platform Super Admin account. It is intended for ordinary registered accounts, not platform-owner recovery.

## 2. Performing a control change

1. Sign in with the Platform Super Admin account.
2. Confirm that a verified authenticator is enrolled and the current session is AAL2.
3. Open Developer Panel → Platform Control.
4. Select the system mode, workspace action or personnel action.
5. Enter a reason of at least 10 characters.
6. Read the confirmation prompt and confirm the intended change.
7. Check the resulting status and refresh Platform control history to verify that the action was recorded.

Every successful action records its actor, scope, old state, new state, reason and timestamp in the private platform control audit table. Ordinary client roles cannot directly insert, update or delete these records.

## 3. Recovery and safe operating rules

- Keep the system in Active mode during normal operation.
- Use Read-only for a controlled change window when users need to view information but must not modify it.
- Use Frozen mode for an emergency service pause, suspected compromise or an approved maintenance shutdown.
- To restore service after a global pause, select Active and record a restoration reason.
- Do not suspend your own Platform Super Admin account.
- Do not suspend all Platform Super Admins. The application protects platform-administrator accounts from personnel suspension.
- Workspace suspension is preferable to global freeze when only one workspace requires isolation.
- Personnel suspension is preferable to workspace suspension when a specific account requires access removal across the platform.
- Do not delete Auth users or application records as a substitute for suspension.
- Keep a second trusted recovery path for the Platform Super Admin account. The current account has no confirmed second authenticator device.

If the Platform Super Admin loses access to its authenticator, use the approved Supabase project-owner recovery procedure outside this application. Do not weaken database policies or expose the service-role key to regain access.

## 4. Security boundary

All mutating Platform Control RPCs require:
- An authenticated Platform Super Admin.
- A verified TOTP factor.
- A current AAL2 session.
- A recorded reason for the change.

The frontend buttons are not the security boundary. The database re-checks the caller's role and AAL2 assurance, and system mode/account status are enforced by restrictive RLS policies and server-side write guards. User suspension also invokes a JWT-protected Edge Function; the Supabase service-role key remains server-side.

## 5. Verification limitations

The live database contract has passed for control-table protection, global RLS gates, write-guard triggers, storage gates and RPC grants. However, separate-user tests of Frozen, Read-only, workspace suspension and account suspension have not yet been completed because the current workspace has only one member. Complete those tests with distinct synthetic accounts before using these controls as an institutional production control.

The controls are implemented in the current demonstration environment. They do not replace a tested disaster-recovery process, institutional approval, independent penetration testing or an approved production hosting arrangement.
