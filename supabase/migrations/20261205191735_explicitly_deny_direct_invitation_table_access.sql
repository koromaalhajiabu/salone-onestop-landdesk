-- Keep invitation records inaccessible through direct client table access.
-- Invitation workflows are exposed only through authenticated, role-checked RPCs.
begin;
drop policy if exists workspace_invitations_deny_client_access on public.workspace_invitations;
create policy workspace_invitations_deny_client_access
on public.workspace_invitations
for all to anon, authenticated
using (false)
with check (false);
commit;