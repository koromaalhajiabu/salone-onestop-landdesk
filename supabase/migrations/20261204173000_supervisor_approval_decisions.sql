-- Supervisor approval and decision records.
-- Safe to apply after the case assignment/deadline migrations.

create table if not exists public.application_recommendations (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null references public.applications(id) on delete restrict,
 organization_id uuid not null references public.organizations(id) on delete restrict,
 recommended_by uuid not null references auth.users(id),
 recommendation text not null check (recommendation in ('approve','decline','request_information','further_review')),
 rationale text not null check (length(trim(rationale)) between 10 and 4000),
 conditions text not null default '',
 created_at timestamptz not null default now()
);
create index if not exists application_recommendations_case_idx on public.application_recommendations(application_id,created_at desc);
alter table public.application_recommendations enable row level security;
revoke all on public.application_recommendations from anon,authenticated;
grant select on public.application_recommendations to authenticated;
drop policy if exists recommendations_read_authorised on public.application_recommendations;
create policy recommendations_read_authorised on public.application_recommendations for select to authenticated using (
 private.has_org_role(organization_id,array['owner','admin','auditor']::text[])
 or recommended_by=(select auth.uid())
 or exists(select 1 from public.applications a where a.id=application_recommendations.application_id and a.assigned_user_id=(select auth.uid()))
);

create table if not exists public.application_decisions (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null references public.applications(id) on delete restrict,
 organization_id uuid not null references public.organizations(id) on delete restrict,
 recommendation_id uuid not null references public.application_recommendations(id) on delete restrict,
 decision text not null check (decision in ('approved','declined','returned_for_review','information_required')),
 decision_reference text not null unique,
 decision_title text not null,
 decision_body text not null,
 conditions text not null default '',
 approved_by uuid not null references auth.users(id),
 approved_by_name text not null,
 approved_at timestamptz not null default now(),
 supersedes_decision_id uuid references public.application_decisions(id),
 created_at timestamptz not null default now()
);
create index if not exists application_decisions_case_idx on public.application_decisions(application_id,approved_at desc);
alter table public.application_decisions enable row level security;
revoke all on public.application_decisions from anon,authenticated;
grant select on public.application_decisions to authenticated;
drop policy if exists decisions_read_applicant_or_workspace on public.application_decisions;
create policy decisions_read_applicant_or_workspace on public.application_decisions for select to authenticated using (
 exists(select 1 from public.applications a where a.id=application_decisions.application_id and (
  a.applicant_user_id=(select auth.uid())
  or private.has_org_role(a.organization_id,array['owner','admin','auditor']::text[])
  or a.assigned_user_id=(select auth.uid())
 ))
);

alter table public.user_notifications drop constraint if exists user_notifications_notification_type_check;
alter table public.user_notifications add constraint user_notifications_notification_type_check
 check(notification_type=any(array['case_submitted','case_status_changed','document_uploaded','document_reviewed','case_assigned','case_timeline_updated','case_deadline_approaching','case_overdue','approval_pending','decision_recorded']::text[]));

drop policy if exists applications_update_staff on public.applications;
create policy applications_update_staff on public.applications for update to authenticated
using(private.has_org_role(organization_id,array['owner','admin']::text[]) or (assigned_user_id=(select auth.uid()) and private.has_org_role(organization_id,array['officer','reviewer']::text[])))
with check(private.has_org_role(organization_id,array['owner','admin']::text[]) or (assigned_user_id=(select auth.uid()) and private.has_org_role(organization_id,array['officer','reviewer']::text[]) and status not in ('Completed','Declined')));

create or replace function private.submit_application_recommendation(p_application_id uuid,p_recommendation text,p_rationale text,p_conditions text default '')
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_app public.applications%rowtype;v_id uuid;
begin
 if (select auth.uid()) is null then raise exception 'Sign in required.'; end if;
 select * into v_app from public.applications where id=p_application_id for update;
 if not found then raise exception 'Case not found.'; end if;
 if not private.has_org_role(v_app.organization_id,array['officer','reviewer']::text[]) and not private.has_org_role(v_app.organization_id,array['owner','admin']::text[]) then raise exception 'Not authorised to submit a recommendation.'; end if;
 if v_app.assigned_user_id is distinct from (select auth.uid()) and not private.has_org_role(v_app.organization_id,array['owner','admin']::text[]) then raise exception 'Only the assigned Officer or Reviewer can submit this recommendation.'; end if;
 if p_recommendation not in ('approve','decline','request_information','further_review') or length(trim(coalesce(p_rationale,'')))<10 then raise exception 'A valid recommendation and rationale of at least 10 characters are required.'; end if;
 insert into public.application_recommendations(application_id,organization_id,recommended_by,recommendation,rationale,conditions) values(v_app.id,v_app.organization_id,(select auth.uid()),p_recommendation,trim(p_rationale),left(coalesce(p_conditions,''),4000)) returning id into v_id;
 insert into public.application_events(application_id,organization_id,actor_user_id,actor_label,action,from_status,to_status,note) values(v_app.id,v_app.organization_id,(select auth.uid()),'Review staff','Recommendation submitted',v_app.status,v_app.status,'Submitted for separate supervisor consideration.');
 insert into public.user_notifications(recipient_user_id,organization_id,application_id,notification_type,title,message)
 select m.user_id,v_app.organization_id,v_app.id,'approval_pending','Supervisor approval required','Case '||v_app.reference_code||' has a recommendation awaiting supervisor consideration.'
 from public.organization_members m where m.organization_id=v_app.organization_id and m.role in ('owner','admin') and m.user_id<>(select auth.uid());
 return v_id;
end $function$;

create or replace function private.record_application_decision(p_recommendation_id uuid,p_decision text,p_decision_title text,p_decision_body text,p_conditions text default '')
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_rec public.application_recommendations%rowtype;v_app public.applications%rowtype;v_actor text;v_id uuid;v_ref text;v_new_status text;
begin
 if (select auth.uid()) is null then raise exception 'Sign in required.'; end if;
 select * into v_rec from public.application_recommendations where id=p_recommendation_id for update;
 if not found then raise exception 'Recommendation not found.'; end if;
 select * into v_app from public.applications where id=v_rec.application_id for update;
 if not private.has_org_role(v_rec.organization_id,array['owner','admin']::text[]) then raise exception 'Only a workspace Owner or Administrator can record a decision.'; end if;
 if v_rec.recommended_by=(select auth.uid()) then raise exception 'The recommending officer cannot approve their own recommendation.'; end if;
 if p_decision not in ('approved','declined','returned_for_review','information_required') or length(trim(coalesce(p_decision_title,'')))<3 or length(trim(coalesce(p_decision_body,'')))<20 then raise exception 'A valid decision title and reason of at least 20 characters are required.'; end if;
 if exists(select 1 from public.application_decisions where recommendation_id=v_rec.id) then raise exception 'This recommendation already has a decision.'; end if;
 select coalesce(nullif(p.full_name,''),u.email,'Workspace supervisor') into v_actor from auth.users u left join public.profiles p on p.id=u.id where u.id=(select auth.uid());
 v_ref:='LDP-'||to_char(now(),'YYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
 v_new_status:=case p_decision when 'approved' then 'Completed' when 'declined' then 'Declined' when 'information_required' then 'Waiting for documents' else 'Under review' end;
 insert into public.application_decisions(application_id,organization_id,recommendation_id,decision,decision_reference,decision_title,decision_body,conditions,approved_by,approved_by_name)
 values(v_app.id,v_rec.organization_id,v_rec.id,p_decision,v_ref,trim(p_decision_title),trim(p_decision_body),left(coalesce(p_conditions,''),4000),(select auth.uid()),coalesce(v_actor,'Workspace supervisor')) returning id into v_id;
 update public.applications set status=v_new_status,review_note=left(trim(p_decision_body),500),updated_at=now() where id=v_app.id;
 insert into public.application_events(application_id,organization_id,actor_user_id,actor_label,action,from_status,to_status,note)
 values(v_app.id,v_rec.organization_id,(select auth.uid()),coalesce(v_actor,'Workspace supervisor'),'Supervisor decision recorded',v_app.status,v_new_status,'Decision reference '||v_ref||'. Immutable decision record.');
 insert into public.user_notifications(recipient_user_id,organization_id,application_id,notification_type,title,message)
 values(v_app.applicant_user_id,v_app.organization_id,v_app.id,'decision_recorded','A case decision has been recorded','A decision has been recorded for request '||v_app.reference_code||'. Reference: '||v_ref||'. Sign in to view the decision letter.');
 return v_id;
end $function$;

grant usage on schema private to authenticated;
grant execute on function private.submit_application_recommendation(uuid,text,text,text) to authenticated;
grant execute on function private.record_application_decision(uuid,text,text,text,text) to authenticated;
create or replace function public.submit_application_recommendation(p_application_id uuid,p_recommendation text,p_rationale text,p_conditions text default '')
returns uuid language sql security invoker set search_path='' as $function$ select private.submit_application_recommendation(p_application_id,p_recommendation,p_rationale,p_conditions) $function$;
create or replace function public.record_application_decision(p_recommendation_id uuid,p_decision text,p_decision_title text,p_decision_body text,p_conditions text default '')
returns uuid language sql security invoker set search_path='' as $function$ select private.record_application_decision(p_recommendation_id,p_decision,p_decision_title,p_decision_body,p_conditions) $function$;
revoke all on function public.submit_application_recommendation(uuid,text,text,text) from public,anon;
revoke all on function public.record_application_decision(uuid,text,text,text,text) from public,anon;
grant execute on function public.submit_application_recommendation(uuid,text,text,text) to authenticated;
grant execute on function public.record_application_decision(uuid,text,text,text,text) to authenticated;
