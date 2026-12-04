-- Restrict global Platform Super Admin visibility to workspace metadata,
-- aggregate counts, controlled membership roster and platform access audit.
drop policy if exists members_read_self_or_admin on public.organization_members;
create policy members_read_self_or_admin on public.organization_members
for select to authenticated using (
  user_id=(select auth.uid())
  or private.has_org_role(organization_id,array['owner','admin'])
);
drop policy if exists service_catalog_read_active on public.service_catalog;
create policy service_catalog_read_active on public.service_catalog
for select to authenticated using (is_active=true);
drop policy if exists applications_read_applicant_or_staff on public.applications;
create policy applications_read_applicant_or_staff on public.applications
for select to authenticated using (
  applicant_user_id=(select auth.uid())
  or private.has_org_role(organization_id,array['owner','admin','officer','reviewer','auditor'])
);
drop policy if exists events_read_applicant_or_staff on public.application_events;
create policy events_read_applicant_or_staff on public.application_events
for select to authenticated using (
  private.has_org_role(organization_id,array['owner','admin','officer','reviewer','auditor'])
  or exists(select 1 from public.applications a
    where a.id=application_id and a.applicant_user_id=(select auth.uid()))
);
create or replace function private.platform_get_workspace_metrics()
returns table(organization_id uuid,member_count bigint,case_count bigint)
language plpgsql stable security definer set search_path=''
as $$
begin
  if (select auth.uid()) is null or not (select private.is_platform_super_admin()) then
    raise exception 'Platform Super Admin permission required' using errcode='42501';
  end if;
  return query
    select o.id,count(distinct m.user_id)::bigint,
      (select count(*) from public.applications a where a.organization_id=o.id)::bigint
    from public.organizations o
    left join public.organization_members m on m.organization_id=o.id
    group by o.id order by o.name;
end;
$$;
revoke all on function private.platform_get_workspace_metrics() from public,anon;
grant execute on function private.platform_get_workspace_metrics() to authenticated;
create or replace function public.platform_get_workspace_metrics()
returns table(organization_id uuid,member_count bigint,case_count bigint)
language sql stable security invoker set search_path=''
as $$ select * from private.platform_get_workspace_metrics(); $$;
revoke all on function public.platform_get_workspace_metrics() from public,anon;
grant execute on function public.platform_get_workspace_metrics() to authenticated;
