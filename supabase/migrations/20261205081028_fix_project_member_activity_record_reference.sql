create or replace function private.log_project_operation_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_row jsonb;
  v_project_id uuid;
  v_record_id uuid;
  v_actor uuid;
  v_type text;
  v_action text;
  v_summary text;
begin
  if tg_op = 'DELETE' then v_row := to_jsonb(old); else v_row := to_jsonb(new); end if;
  v_type := case tg_table_name
    when 'projects' then 'project'
    when 'project_members' then 'team_member'
    when 'project_work_items' then 'work_item'
    when 'consultation_events' then 'consultation'
    when 'resettlement_commitments' then 'commitment'
    when 'project_evidence' then 'evidence'
    else tg_table_name
  end;
  v_record_id := case
    when tg_table_name = 'project_members' then (v_row->>'user_id')::uuid
    else (v_row->>'id')::uuid
  end;
  v_project_id := case
    when tg_table_name = 'projects' then (v_row->>'id')::uuid
    else (v_row->>'project_id')::uuid
  end;
  v_actor := (select auth.uid());
  v_action := lower(tg_op);
  v_summary := v_type || ' ' || v_action;
  if tg_table_name='project_work_items' and tg_op='UPDATE'
     and (to_jsonb(new)->>'status') is distinct from (to_jsonb(old)->>'status') then
    v_summary := 'work item status changed to ' || coalesce(to_jsonb(new)->>'status','unknown');
  elsif tg_table_name='resettlement_commitments' and tg_op='UPDATE'
     and (to_jsonb(new)->>'status') is distinct from (to_jsonb(old)->>'status') then
    v_summary := 'resettlement plan commitment status changed to ' || coalesce(to_jsonb(new)->>'status','unknown');
  end if;
  insert into public.project_activity(project_id,actor_user_id,record_type,record_id,action,summary)
  values(v_project_id,v_actor,v_type,v_record_id,v_action,v_summary);
  if tg_op='DELETE' then return old; end if;
  return new;
end;
$function$;

revoke all on function private.log_project_operation_activity() from public,anon,authenticated;
