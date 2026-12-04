-- Case assignment, SLA tracking, escalation reminders and history.

alter table public.applications
  add column if not exists assigned_at timestamptz,
  add column if not exists due_at timestamptz,
  add column if not exists escalation_level smallint not null default 0,
  add column if not exists last_escalated_at timestamptz;

alter table public.applications drop constraint if exists applications_escalation_level_check;
alter table public.applications add constraint applications_escalation_level_check check (escalation_level between 0 and 2);

-- Extend the notification type allow-list for assignment and deadline alerts.
alter table public.user_notifications
  drop constraint if exists user_notifications_notification_type_check;
alter table public.user_notifications
  add constraint user_notifications_notification_type_check
  check (notification_type = any(array[
    'case_submitted','case_status_changed','document_uploaded','document_reviewed',
    'case_assigned','case_timeline_updated','case_deadline_approaching','case_overdue'
  ]::text[]));

create index if not exists applications_org_due_active_idx on public.applications (organization_id, due_at) where due_at is not null and status not in ('Completed','Declined');
create index if not exists applications_assignee_active_idx on public.applications (assigned_user_id, due_at) where assigned_user_id is not null and status not in ('Completed','Declined');

create table if not exists public.application_assignment_history (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  assigned_to_user_id uuid references auth.users(id) on delete set null,
  assigned_to_name text,
  assigned_to_email text,
  assigned_by_user_id uuid references auth.users(id) on delete set null,
  assigned_by_name text not null,
  due_at timestamptz,
  assignment_note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists assignment_history_case_created_idx on public.application_assignment_history(application_id, created_at desc);
alter table public.application_assignment_history enable row level security;
revoke all on public.application_assignment_history from anon, authenticated;
grant select on public.application_assignment_history to authenticated;
drop policy if exists assignment_history_admin_read on public.application_assignment_history;
create policy assignment_history_admin_read on public.application_assignment_history for select to authenticated using (private.has_org_role(organization_id, array['owner','admin','auditor']::text[]));

create or replace function private.workspace_list_case_assignees(p_organization_id uuid)
returns table(user_id uuid, display_name text, email text, role text)
language plpgsql stable security definer set search_path = ''
as $function$
begin
  if (select auth.uid()) is null or not private.has_org_role(p_organization_id, array['owner','admin']::text[]) then
    raise exception 'You are not authorised to manage assignments in this workspace.';
  end if;
  return query
    select m.user_id, coalesce(nullif(p.full_name,''), nullif(u.raw_user_meta_data->>'full_name',''), u.email), u.email::text, m.role
    from public.organization_members m join auth.users u on u.id=m.user_id
    left join public.profiles p on p.id=m.user_id
    where m.organization_id=p_organization_id and m.role in ('officer','reviewer') and u.email_confirmed_at is not null
    order by m.role, coalesce(nullif(p.full_name,''), nullif(u.raw_user_meta_data->>'full_name',''), u.email);
end;
$function$;

create or replace function public.workspace_list_case_assignees(p_organization_id uuid)
returns table(user_id uuid, display_name text, email text, role text)
language sql stable set search_path = ''
as $function$ select * from private.workspace_list_case_assignees(p_organization_id); $function$;
grant execute on function private.workspace_list_case_assignees(uuid) to authenticated;
grant execute on function public.workspace_list_case_assignees(uuid) to authenticated;
revoke all on function public.workspace_list_case_assignees(uuid) from anon, public;

create or replace function private.assign_application(p_application_id uuid,p_assigned_to_user_id uuid,p_due_at timestamptz default null,p_assignment_note text default '')
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_app public.applications%rowtype;
  v_assignee_name text;
  v_assignee_email text;
  v_actor_name text;
  v_note text := left(coalesce(p_assignment_note,''), 1000);
begin
  if (select auth.uid()) is null then raise exception 'Sign in before assigning a case.'; end if;
  select * into v_app from public.applications a where a.id=p_application_id for update;
  if not found then raise exception 'The requested case was not found.'; end if;
  if not private.has_org_role(v_app.organization_id, array['owner','admin']::text[]) then raise exception 'Only workspace Owners and Administrators can assign cases.'; end if;
  if p_due_at is not null and p_due_at<=now() then raise exception 'The deadline must be in the future.'; end if;
  if p_assigned_to_user_id is null and p_due_at is not null then raise exception 'Assign an Officer or Reviewer before setting a deadline.'; end if;
  if p_assigned_to_user_id is not null then
    select coalesce(nullif(p.full_name,''),nullif(u.raw_user_meta_data->>'full_name',''),u.email),u.email::text
    into v_assignee_name,v_assignee_email
    from public.organization_members m join auth.users u on u.id=m.user_id
    left join public.profiles p on p.id=m.user_id
    where m.organization_id=v_app.organization_id and m.user_id=p_assigned_to_user_id
      and m.role in ('officer','reviewer') and u.email_confirmed_at is not null;
    if not found then raise exception 'Choose a verified Officer or Reviewer in this workspace.'; end if;
  end if;
  select coalesce(nullif(p.full_name,''),nullif(u.raw_user_meta_data->>'full_name',''),u.email,'Workspace administrator')
  into v_actor_name from auth.users u left join public.profiles p on p.id=u.id where u.id=(select auth.uid());
  update public.applications set assigned_user_id=p_assigned_to_user_id,assigned_at=case when p_assigned_to_user_id is null then null else now() end,due_at=p_due_at,escalation_level=0,last_escalated_at=null where id=p_application_id;
  insert into public.application_assignment_history(application_id,organization_id,assigned_to_user_id,assigned_to_name,assigned_to_email,assigned_by_user_id,assigned_by_name,due_at,assignment_note)
  values(v_app.id,v_app.organization_id,p_assigned_to_user_id,v_assignee_name,v_assignee_email,(select auth.uid()),coalesce(v_actor_name,'Workspace administrator'),p_due_at,v_note);
  if p_assigned_to_user_id is not null then
    insert into public.user_notifications(recipient_user_id,organization_id,application_id,notification_type,title,message)
    values(p_assigned_to_user_id,v_app.organization_id,v_app.id,'case_assigned','A case has been assigned to you',
      'Case '||v_app.reference_code||' has been assigned to you for administrative review.'||
      case when p_due_at is null then '' else ' Target deadline: '||to_char(p_due_at at time zone 'UTC','YYYY-MM-DD HH24:MI')||' UTC.' end);
  end if;
  if v_app.applicant_user_id is not null and p_due_at is distinct from v_app.due_at then
    insert into public.user_notifications(recipient_user_id,organization_id,application_id,notification_type,title,message)
    values(v_app.applicant_user_id,v_app.organization_id,v_app.id,'case_timeline_updated','Your case timeline was updated',
      'A processing target date has been '||case when p_due_at is null then 'removed' else 'set or updated' end||
      ' for request '||v_app.reference_code||'. This is an administrative target, not a guarantee or statutory deadline.');
  end if;
  return jsonb_build_object('success',true,'application_id',v_app.id,'assigned_user_id',p_assigned_to_user_id,'assigned_at',case when p_assigned_to_user_id is null then null else now() end,'due_at',p_due_at);
end;
$function$;

create or replace function public.assign_application(p_application_id uuid,p_assigned_to_user_id uuid,p_due_at timestamptz default null,p_assignment_note text default '')
returns jsonb language sql set search_path = ''
as $function$ select private.assign_application(p_application_id,p_assigned_to_user_id,p_due_at,p_assignment_note); $function$;
grant execute on function private.assign_application(uuid,uuid,timestamptz,text) to authenticated;
grant execute on function public.assign_application(uuid,uuid,timestamptz,text) to authenticated;
revoke all on function public.assign_application(uuid,uuid,timestamptz,text) from anon, public;

create or replace function private.log_application_event()
returns trigger language plpgsql security definer set search_path = ''
as $function$
declare
  v_actor text; v_action text; v_from text; v_to text; v_note text;
begin
  select coalesce(nullif(p.full_name,''),'Authenticated user') into v_actor from public.profiles p where p.id=(select auth.uid());
  if tg_op='INSERT' then v_action:='Case submitted';v_from:=null;v_to:=new.status;v_note:='';
  else
    v_action:='Case updated';v_from:=old.status;v_to:=new.status;v_note:=coalesce(new.review_note,'');
    if old.status is distinct from new.status then v_action:='Status changed';
    elsif old.assigned_user_id is distinct from new.assigned_user_id then
      v_action:=case when new.assigned_user_id is null then 'Case unassigned' else 'Case assigned or reassigned' end;
      v_note:='Assignment recorded in the restricted assignment history.';
    elsif old.due_at is distinct from new.due_at then v_action:='Processing target date updated';v_note:='Target date is administrative guidance only.';
    end if;
  end if;
  insert into public.application_events(application_id,organization_id,actor_user_id,actor_label,action,from_status,to_status,note)
  values(new.id,new.organization_id,(select auth.uid()),coalesce(v_actor,'System'),v_action,v_from,v_to,v_note);
  return new;
end;
$function$;

create or replace function private.process_case_deadline_escalations()
returns integer language plpgsql security definer set search_path = ''
as $function$
declare v_case record;v_recipient record;v_level smallint;v_count integer:=0;v_type text;v_title text;v_message text;
begin
  for v_case in
    select a.id,a.organization_id,a.reference_code,a.assigned_user_id,a.status,a.due_at,a.escalation_level,a.last_escalated_at
    from public.applications a
    where a.due_at is not null and a.status not in ('Completed','Declined')
      and ((a.due_at>now() and a.due_at<=now()+interval '24 hours' and a.escalation_level<1)
        or (a.due_at<=now() and (a.last_escalated_at is null or a.last_escalated_at<now()-interval '24 hours')))
    order by a.due_at for update skip locked
  loop
    v_level:=case when v_case.due_at<=now() then 2 else 1 end;
    if v_level=1 then v_type:='case_deadline_approaching';v_title:='Case deadline approaching';v_message:='Case '||v_case.reference_code||' has a target deadline within 24 hours.';
    else v_type:='case_overdue';v_title:='Case deadline missed';v_message:='Case '||v_case.reference_code||' is past its target deadline and requires administrative attention.';end if;
    for v_recipient in
      select distinct m.user_id from public.organization_members m where m.organization_id=v_case.organization_id and m.role in ('owner','admin')
      union select v_case.assigned_user_id where v_case.assigned_user_id is not null
    loop
      insert into public.user_notifications(recipient_user_id,organization_id,application_id,notification_type,title,message)
      values(v_recipient.user_id,v_case.organization_id,v_case.id,v_type,v_title,v_message);
    end loop;
    update public.applications set escalation_level=greatest(escalation_level,v_level),last_escalated_at=now() where id=v_case.id;
    insert into public.application_events(application_id,organization_id,actor_user_id,actor_label,action,from_status,to_status,note)
    values(v_case.id,v_case.organization_id,null,'System',case when v_level=1 then 'Deadline reminder issued' else 'Overdue case escalated' end,v_case.status,v_case.status,'Automated in-app notice sent to the assigned team and workspace administrators.');
    v_count:=v_count+1;
  end loop;
  return v_count;
end;
$function$;
revoke all on function private.process_case_deadline_escalations() from public,anon,authenticated;

create extension if not exists pg_cron;
do $schedule$
declare v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname='salone-onestop-case-deadline-escalations' limit 1;
  if v_job_id is not null then perform cron.unschedule(v_job_id); end if;
  perform cron.schedule('salone-onestop-case-deadline-escalations','0 * * * *','select private.process_case_deadline_escalations();');
end;
$schedule$;
