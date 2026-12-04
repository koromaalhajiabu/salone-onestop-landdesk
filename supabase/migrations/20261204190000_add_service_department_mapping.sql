alter table public.service_catalog
  add column if not exists department_name text;
alter table public.service_catalog drop constraint if exists service_catalog_department_name_length;
alter table public.service_catalog add constraint service_catalog_department_name_length
  check (department_name is null or length(trim(department_name)) between 2 and 160);
drop policy if exists service_catalog_department_manage on public.service_catalog;
create policy service_catalog_department_manage on public.service_catalog for update to authenticated
  using (private.has_org_role(organization_id, array['owner','admin']))
  with check (private.has_org_role(organization_id, array['owner','admin']));
grant update (department_name) on public.service_catalog to authenticated;
comment on column public.service_catalog.department_name is
  'Administrative department or service unit responsible for this service; populated only from institution-approved organizational mapping.';