# LandDesk — Salone OneStop (Koroma Leone Tech)

**First commercial product:** a land-service case-management workspace for survey firms, property/estate offices, legal practices and other authorized land-service providers in Sierra Leone.

LandDesk helps a team create a file reference, record a client's request, organize a document-readiness checklist, assign review work, track status changes and export a case register. It is deliberately **not** a land-title registry, cadastral authority, public ownership search, NIN verifier or government payment gateway.

## What's in this release

- Responsive, installable PWA shell for Android and desktop.
- Authentication-first entry screen with sign-in, account registration, password reset and recovery.
- Separate Platform Super Admin control plane for the designated software developer.
- Platform workspace directory, account-role assignment for existing registered users, and a separate audit trail for permission changes.
- Local demonstration mode with fictional sample cases and browser-only storage.
- Case intake for land document review, survey coordination, enquiries, transfer administration, leases and customary-document support.
- Case register, filters, case details, document-readiness checklist and CSV export.
- Officer review queue with status changes and notes.
- Supabase Auth and Postgres integration path using a public publishable key and database Row Level Security (RLS).
- Database-generated activity events for case create/update actions.
- Private-by-default case access: applicants see their own cases; authorized organization members see their organization's cases.

## Run the demonstration

1. Upload the contents of this folder to a new GitHub repository owned by Koroma Leone Tech.
2. In GitHub, open **Settings → Pages**.
3. Set **Source: Deploy from a branch**, branch **main**, folder **/(root)**, and save.
4. Open the GitHub Pages URL. The demo uses fictional records stored in that browser only.
5. To install on Android Chrome, open the published site, use the browser menu, and choose **Install app** or **Add to Home screen** when offered.

The demo is not a multi-user database. Browser data may be cleared with browser storage and is not shared across devices.

## Connect a Supabase backend

Use a separate Supabase project for LandDesk. Do not reuse the SLFA databases or another product's database. The SQL migration creates the pilot organization and starter service catalogue.

1. Create a Supabase project for LandDesk.
2. In **SQL Editor**, run `supabase/migrations/202612040001_landdesk_core.sql`, then run `supabase/migrations/202612040002_platform_super_admin.sql`, `supabase/migrations/202612040003_tighten_platform_admin_data_scope.sql` and `supabase/migrations/202612040004_verified_workspace_role_assignment.sql`.
3. In **Project Settings → API**, copy the project URL and the **publishable key**. Do not copy a service-role/secret key into the browser.
4. Edit `config.js` and replace `YOUR_SUPABASE_PROJECT_URL` and `YOUR_SUPABASE_PUBLISHABLE_KEY`.
5. Check **Project Settings → API → Data API**. If the `public` schema is not exposed to the Data API, enable it deliberately. The RLS policies and SQL grants in the migration still apply; exposure and row access are separate controls.
6. Enable email authentication in Supabase Auth. Configure the site URL and redirect URL to the GitHub Pages URL. The default app page is the sign-in screen; a valid session is required to open the workspace dashboard.
7. Create your first account using the app's **Sign in → Create a new account** action. Verify email if confirmation is enabled.
8. Promote only the trusted workspace owner to the pilot organization's `owner` role using the SQL below. Replace the email with the actual account you just created:

```sql
insert into public.organization_members (organization_id, user_id, role)
select o.id, u.id, 'owner'
from public.organizations o
join auth.users u on lower(u.email) = lower('YOUR-OWNER-EMAIL@example.com')
where o.slug = 'klt-landdesk-pilot'
on conflict (organization_id, user_id) do update set role = excluded.role;
```

9. To add an officer, reviewer or auditor, first have that person create an account, then add their membership through trusted SQL (replace the email and role):

```sql
insert into public.organization_members (organization_id, user_id, role)
select o.id, u.id, 'officer'
from public.organizations o
join auth.users u on lower(u.email) = lower('OFFICER-EMAIL@example.com')
where o.slug = 'klt-landdesk-pilot'
on conflict (organization_id, user_id) do update set role = excluded.role;
```

10. Sign out and sign back in. The owner account should now see the Officer Desk and cases routed to that organization. Citizens can create accounts and submit to an active service; they can only read their own cases. Officers/reviewers can update case status. Auditors are read-only.
11. Run the manual checks in `docs/SECURITY-AND-PILOT-CHECKLIST.md` before entering real client data.

**Important:** Supabase project URL + publishable key are public client configuration, not secrets. Never put `service_role`, secret API keys, database passwords or provider credentials in `config.js`, HTML, JavaScript or GitHub Pages.

## Platform Super Admin

Platform Super Admin is a separate developer-level permission. It is not a workspace role and is not stored in user-editable profile metadata. The platform role is held in `public.platform_admins`, protected by RLS, and the browser has no insert/update/delete grant on that table. The designated platform administrator can inspect the workspace directory and aggregate membership/case totals, list a workspace's registered members, and assign existing registered accounts to the workspace roles `owner`, `admin`, `officer`, `reviewer` or `auditor`.

Workspace role assignments are executed by database functions that verify the caller's Platform Super Admin permission. The function prevents changing the platform owner's own workspace owner role and prevents demoting the last owner of a workspace. Each access change is written to `public.platform_admin_audit`. Anonymous callers cannot execute the role-assignment function. Do not expose service-role or secret API keys to the PWA.

For a new installation, after applying both migrations and registering the trusted developer account, designate the developer using trusted SQL in the Supabase SQL Editor. Replace the placeholder with the registered developer email; never put the real email into a public migration or client file:

```sql
insert into public.platform_admins(user_id, role, is_active)
select id, 'platform_super_admin', true
from auth.users
where lower(email) = lower('YOUR-PLATFORM-OWNER-EMAIL@example.com')
  and email_confirmed_at is not null
on conflict (user_id) do update
set role = excluded.role, is_active = true;
```

Only the platform administrator can see the **Platform control** navigation item. Platform Super Admin status must be assigned through trusted database administration, not through the customer-facing UI.

## Deployment model

GitHub Pages serves the static PWA. Supabase provides authentication and Postgres data. This aligns with a low-cost GitHub Pages + Supabase approach and avoids requiring a Vercel deployment. For private file storage, background SMS, USSD, payment callbacks, spatial parcel operations or integrations with public agencies, add a trusted server-side service/Edge Function after agreeing access, security, retention and support terms. Do not put private provider credentials in the browser.

## What is intentionally not live yet

- NCRA/NIN lookup: requires an approved integration, an MoU, defined purpose, user consent and data-protection review. The current form does not ask for NIN.
- Orange Money / AfriMoney: no live collection or transaction initiation. Any payment area must use a merchant agreement and verified server-side callbacks. Never collect a PIN or OTP in LandDesk.
- Government fees: the app does not set or receive statutory government fees. A future deployment must keep official fees separate from the software subscription and professional service charges.
- Land ownership search, title issuance, legal transfer approval and boundary adjudication: not provided. Only an authorized government registry or qualified authority can confirm those matters.
- File uploads: not enabled in this first pilot build. The checklist records whether documents were sighted; it does not store document images or deeds. Add private bucket policies, retention controls, malware scanning and consent notices before uploads.
- USSD / SMS: no live short-code endpoint is configured. This needs a provider account, shortcode/USSD allocation, webhook verification and abuse controls.
- PostGIS parcel geometry / overlap detection: planned for a later phase after parcel data governance and official-source permissions are agreed. If enabled in Supabase, install PostGIS in the dedicated `extensions` schema, not `public`.

## Commercial route to revenue

Start by selling a workflow improvement to a paying organization, not by selling a national-government promise. Target a small number of survey firms, property/estate managers, land-focused legal practices and authorized land-service offices. Offer a paid setup and data-cleanup/migration service, plus a monthly workspace licence and optional training/support. Price only after interviews and a short time-and-cost baseline; the amounts in the original concept should not be used until willingness-to-pay is tested.

The pilot should prove measurable results: time to find a file, percentage of incomplete files, number of cases past due, average time between status changes, duplicate/missing-document rates, and staff hours spent preparing reports. Get written permission before importing any real land or client records.

## Product ownership

Product: LandDesk — Salone OneStop  
Developer: Koroma Leone Tech  
Initial release: pilot-ready workflow demonstration; production use requires the deployment and security checklist below.
