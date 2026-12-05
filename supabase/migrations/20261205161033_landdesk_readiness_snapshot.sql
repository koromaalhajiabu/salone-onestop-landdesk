create or replace function public.landdesk_readiness_snapshot()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $function$
declare
  v_project_tables jsonb;
  v_public_security_definer_count integer;
begin
  if auth.uid() is null or not coalesce(private.is_privileged_landdesk_user(), false) then
    raise exception 'Platform administrator access is required for the LandDesk readiness snapshot'
      using errcode = '42501';
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'table_name', expected.table_name,
        'exists', (c.oid is not null),
        'rls_enabled', coalesce(c.relrowsecurity, false),
        'policy_count', coalesce(policy_counts.policy_count, 0)
      ) order by expected.table_name
    ),
    '[]'::jsonb
  )
  into v_project_tables
  from (values
    ('projects'),
    ('project_members'),
    ('project_work_items'),
    ('consultation_events'),
    ('resettlement_commitments'),
    ('project_evidence'),
    ('project_activity'),
    ('project_sites'),
    ('affected_asset_refs')
  ) as expected(table_name)
  left join pg_catalog.pg_class c
    on c.relname = expected.table_name
   and c.relnamespace = 'public'::pg_catalog.regnamespace
   and c.relkind = 'r'
  left join lateral (
    select pg_catalog.count(*)::integer as policy_count
    from pg_catalog.pg_policies p
    where p.schemaname = 'public'
      and p.tablename = expected.table_name
  ) policy_counts on true;

  select pg_catalog.count(*)::integer
  into v_public_security_definer_count
  from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.prosecdef = true;

  return pg_catalog.jsonb_build_object(
    'checked_at', pg_catalog.now(),
    'project_tables', v_project_tables,
    'public_security_definer_count', v_public_security_definer_count
  );
end;
$function$;

revoke all on function public.landdesk_readiness_snapshot() from public, anon;
grant execute on function public.landdesk_readiness_snapshot() to authenticated;
