# Privileged account MFA rollout

## Who is covered

The Security & MFA navigation is available to Platform Super Admins and workspace Owners/Administrators. Authentication uses Supabase Auth TOTP factors. No SMS provider or Twilio configuration is required.

## Enrolment

1. Sign in and open **Security & MFA** near the start of the navigation.
2. Select **Set up an authenticator**.
3. Scan the displayed QR code with a compatible authenticator app, or enter the manual setup key.
4. Enter the current code to verify and activate the factor.
5. Repeat the process using a second authenticator app or another device you control.
6. Keep setup keys private. Do not put them in GitHub, screenshots, support tickets or test evidence.

## Sign-in

After a factor is verified, Supabase Auth requires an AAL2 session for the account. At subsequent sign-ins, the application detects the AAL1-to-AAL2 transition and holds the workspace behind the six-digit authenticator challenge. After successful verification, protected application data loads.

## Database enforcement

A verified TOTP factor on a privileged account activates the database AAL2 checks for that account. The change is per account: it does not globally block privileged accounts that have not enrolled. Restrictive RLS policies apply the check to all RLS-enabled public application tables and private Storage object metadata. A write-guard trigger provides additional protection for writes performed through SECURITY DEFINER routines.

An already issued signed download URL remains usable until its expiry because it is a bearer link. The application uses short-lived signed URLs; avoid sharing them and retain the existing short expiry.

## Recovery and factor removal

Supabase MFA does not provide recovery codes. Enrol and verify a second authenticator on a separate device before signing out. A factor can be removed from Security & MFA while the user has a valid session and meets Supabase's unenrolment requirements. If all authenticators are lost and the user cannot complete MFA, a project administrator may need to remove the lost factor through Supabase Auth as a controlled recovery action.

## Required live verification

Use the primary privileged account and fictional test accounts only:

- Enrol and verify one authenticator.
- Enrol and verify a second authenticator on another device.
- Sign out, sign in with password, and confirm the AAL2 challenge appears before the workspace.
- Complete the challenge and confirm the workspace opens.
- In a controlled test, verify that an enrolled privileged account with an AAL1 token cannot read protected tables, upload/read protected Storage objects or invoke privileged writes.
- Confirm non-privileged test users are not blocked by the privileged-account policy.

The feature and database rules are deployed, but user enrollment and end-to-end browser verification are outstanding. Do not store authenticator setup keys or one-time codes in the acceptance evidence register.
