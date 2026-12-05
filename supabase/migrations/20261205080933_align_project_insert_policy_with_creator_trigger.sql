drop policy if exists projects_insert_workspace_owner on public.projects;
create policy projects_insert_workspace_owner
on public.projects for insert to authenticated
with check (private.has_org_role(organization_id,array['owner','admin']::text[]));
