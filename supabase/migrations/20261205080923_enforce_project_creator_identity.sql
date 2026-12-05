create or replace function private.set_project_creator()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in is required to create a project.';
  end if;
  new.created_by := (select auth.uid());
  return new;
end;
$function$;

drop trigger if exists projects_set_creator on public.projects;
create trigger projects_set_creator
before insert on public.projects
for each row execute function private.set_project_creator();

revoke all on function private.set_project_creator() from public, anon, authenticated;
