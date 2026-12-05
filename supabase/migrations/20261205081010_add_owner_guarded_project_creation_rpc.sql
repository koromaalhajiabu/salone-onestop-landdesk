create or replace function private.create_project(
  p_organization_id uuid,
  p_project_code text,
  p_name text,
  p_sector text,
  p_proponent text,
  p_implementation_unit text default '',
  p_description text default '',
  p_districts text[] default '{}'::text[],
  p_communities text[] default '{}'::text[],
  p_start_date date default null,
  p_end_date date default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_project_id uuid;
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null then
    raise exception 'Sign in is required to create a project.';
  end if;
  if not private.has_org_role(p_organization_id,array['owner','admin']::text[]) then
    raise exception 'Only an organisation Owner or Administrator can register a project.';
  end if;
  if length(trim(coalesce(p_project_code,''))) < 2
     or length(trim(coalesce(p_name,''))) < 3
     or length(trim(coalesce(p_proponent,''))) < 2 then
    raise exception 'Project code, project name and proponent are required.';
  end if;
  insert into public.projects(
    organization_id,project_code,name,sector,proponent,
    implementation_unit,description,districts,communities,
    start_date,end_date,status
  ) values (
    p_organization_id,upper(trim(p_project_code)),trim(p_name),p_sector,trim(p_proponent),
    coalesce(p_implementation_unit,''),coalesce(p_description,''),
    coalesce(p_districts,'{}'::text[]),coalesce(p_communities,'{}'::text[]),
    p_start_date,p_end_date,'planning'
  ) returning id into v_project_id;
  return v_project_id;
end;
$function$;

create or replace function public.create_project(
  p_organization_id uuid,
  p_project_code text,
  p_name text,
  p_sector text,
  p_proponent text,
  p_implementation_unit text default '',
  p_description text default '',
  p_districts text[] default '{}'::text[],
  p_communities text[] default '{}'::text[],
  p_start_date date default null,
  p_end_date date default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $function$
  select private.create_project(
    p_organization_id,p_project_code,p_name,p_sector,p_proponent,
    p_implementation_unit,p_description,p_districts,p_communities,p_start_date,p_end_date
  );
$function$;

revoke all on function private.create_project(uuid,text,text,text,text,text,text,text[],text[],date,date) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.create_project(uuid,text,text,text,text,text,text,text[],text[],date,date) to authenticated;
revoke all on function public.create_project(uuid,text,text,text,text,text,text,text[],text[],date,date) from public,anon;
grant execute on function public.create_project(uuid,text,text,text,text,text,text,text[],text[],date,date) to authenticated;
revoke insert on public.projects from authenticated;
