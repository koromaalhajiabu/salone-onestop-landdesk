create or replace function private.platform_assert_control_reader()
returns uuid language plpgsql stable security definer set search_path=''
as $$
declare v_actor uuid := (select auth.uid());
begin
  if v_actor is null or not (select private.is_platform_super_admin()) then
    raise exception 'Platform Super Admin permission required' using errcode='42501';
  end if;
  if not (select private.privileged_aal2_policy_ok()) then
    raise exception 'Complete the authenticator challenge before viewing platform-control records.' using errcode='42501';
  end if;
  return v_actor;
end;
$$;
create or replace function private.platform_get_control_snapshot()
returns jsonb language plpgsql stable security definer set search_path=''
as $$
declare v_actor uuid; v_result jsonb;
begin
  v_actor:=private.platform_assert_control_reader();
  select jsonb_build_object(
    'mode',s.mode,'reason',s.reason,'changed_at',s.changed_at,
    'changed_by',coalesce(u.email,'Platform administrator'),
    'workspaces',coalesce((select jsonb_agg(jsonb_build_object(
      'id',o.id,'name',o.name,'slug',o.slug,'is_active',o.is_active,
      'member_count',(select count(*) from public.organization_members m where m.organization_id=o.id)
    ) order by o.name) from public.organizations o),'[]'::jsonb),
    'recent_audit',coalesce((select jsonb_agg(jsonb_build_object(
      'id',a.id,'action',a.action,'scope_type',a.scope_type,
      'organization_id',a.organization_id,'workspace_name',o.name,
      'target_user_id',a.target_user_id,'target_email',a.target_email,
      'old_state',a.old_state,'new_state',a.new_state,'reason',a.reason,
      'created_at',a.created_at,'actor_email',coalesce(au.email,'System')
    ) order by a.created_at desc)
    from (select * from public.platform_control_audit order by created_at desc limit 30) a
    left join public.organizations o on o.id=a.organization_id
    left join auth.users au on au.id=a.actor_user_id),'[]'::jsonb)
  ) into v_result
  from public.platform_control_state s left join auth.users u on u.id=s.changed_by
  where s.singleton=true;
  return coalesce(v_result,'{}'::jsonb);
end;
$$;
revoke all on function private.platform_assert_control_reader() from public,anon;
grant execute on function private.platform_assert_control_reader() to authenticated;
