-- Restrict project team membership changes to organisation Owners and Administrators.
-- The project UI exposes team controls only to these workspace roles; enforce the same rule in RLS.

begin;

drop policy if exists project_members_insert_project_manager on public.project_members;
drop policy if exists project_members_delete_project_manager on public.project_members;

create policy project_members_insert_workspace_admin
on public.project_members
for insert
to authenticated
with check (
  added_by = (select auth.uid())
  and private.is_workspace_member(organization_id, user_id)
  and private.has_org_role(organization_id, array['owner','admin']::text[])
);

create policy project_members_delete_workspace_admin
on public.project_members
for delete
to authenticated
using (
  private.has_org_role(organization_id, array['owner','admin']::text[])
);

commit;
