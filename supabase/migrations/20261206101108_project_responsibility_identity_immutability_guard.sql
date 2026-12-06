-- Prevent project responsibility records from being reassigned or having their creator rewritten.
create or replace function private.set_project_responsibility_updated_by()
returns trigger language plpgsql set search_path=''
as $fn$
begin
  if new.id is distinct from old.id
     or new.project_id is distinct from old.project_id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'The responsibility record identity, project assignment and original creator are immutable.'
      using errcode='42501';
  end if;
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$fn$;