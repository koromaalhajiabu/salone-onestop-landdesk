-- 202612040005_secure_application_document_management.sql
-- Private case-linked supporting document storage, RLS and audit events.

alter table public.applications
  add constraint applications_id_org_unique unique (id, organization_id);

create table public.application_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null,
  organization_id uuid not null references public.organizations(id),
  uploaded_by uuid not null references auth.users(id),
  storage_path text not null unique,
  original_filename text not null check (length(original_filename) between 1 and 255),
  mime_type text not null check (mime_type in ('application/pdf','image/jpeg','image/png')),
  file_size bigint not null check (file_size > 0 and file_size <= 10485760),
  status text not null default 'pending' check (status in ('pending','verified','rejected')),
  review_note text not null default '' check (length(review_note) <= 1000),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint application_documents_app_org_match
    foreign key (application_id, organization_id)
    references public.applications(id, organization_id)
);

create index application_documents_app_created_idx
  on public.application_documents(application_id, created_at desc);
create index application_documents_org_status_idx
  on public.application_documents(organization_id, status, created_at desc);

alter table public.application_documents enable row level security;
revoke all on table public.application_documents from anon, authenticated;
grant select on table public.application_documents to authenticated;
grant insert (application_id, organization_id, uploaded_by, storage_path, original_filename, mime_type, file_size, status)
  on table public.application_documents to authenticated;
grant update (status, review_note, reviewed_by, reviewed_at)
  on table public.application_documents to authenticated;

create policy application_documents_read_applicant_or_staff
on public.application_documents for select to authenticated
using (
  exists (
    select 1 from public.applications a
    where a.id = application_documents.application_id
      and a.organization_id = application_documents.organization_id
      and (a.applicant_user_id = (select auth.uid())
        or private.has_org_role(a.organization_id, array['owner','admin','officer','reviewer','auditor']))
  )
);

create policy application_documents_insert_uploader
on public.application_documents for insert to authenticated
with check (
  uploaded_by = (select auth.uid())
  and status = 'pending'
  and reviewed_by is null
  and reviewed_at is null
  and exists (
    select 1 from public.applications a
    where a.id = application_documents.application_id
      and a.organization_id = application_documents.organization_id
      and (a.applicant_user_id = (select auth.uid())
        or private.has_org_role(a.organization_id, array['owner','admin','officer','reviewer']))
  )
);

create policy application_documents_review_staff
on public.application_documents for update to authenticated
using (private.has_org_role(organization_id, array['owner','admin','officer','reviewer']))
with check (
  private.has_org_role(organization_id, array['owner','admin','officer','reviewer'])
  and ((status = 'pending' and reviewed_by is null and reviewed_at is null)
    or (status in ('verified','rejected') and reviewed_by = (select auth.uid()) and reviewed_at is not null))
);

create trigger application_documents_updated_at before update on public.application_documents
for each row execute function private.set_updated_at();

create or replace function private.log_application_document_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor text;
  v_action text;
  v_note text;
begin
  select coalesce(nullif(full_name,''),'Authenticated user') into v_actor
    from public.profiles where id = (select auth.uid());
  if tg_op = 'INSERT' then
    v_action := 'Supporting document uploaded: ' || new.original_filename;
    v_note := 'Document submitted for review.';
  else
    v_action := 'Supporting document status changed: ' || new.original_filename || ' → ' || new.status;
    v_note := coalesce(new.review_note,'');
  end if;
  insert into public.application_events(application_id,organization_id,actor_user_id,actor_label,action,note)
  values (new.application_id,new.organization_id,(select auth.uid()),coalesce(v_actor,'System'),v_action,v_note);
  return new;
end;
$$;
revoke all on function private.log_application_document_event() from public, anon, authenticated;

create trigger application_documents_audit_event
after insert or update of status, review_note on public.application_documents
for each row execute function private.log_application_document_event();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('land-service-documents','land-service-documents',false,10485760,array['application/pdf','image/jpeg','image/png']::text[]);

create policy land_docs_read_case_access on storage.objects for select to authenticated
using (
  bucket_id = 'land-service-documents'
  and array_length(storage.foldername(name),1) = 3
  and exists (
    select 1 from public.applications a
    where a.id::text = (storage.foldername(name))[2]
      and a.organization_id::text = (storage.foldername(name))[1]
      and (a.applicant_user_id = (select auth.uid())
        or private.has_org_role(a.organization_id, array['owner','admin','officer','reviewer','auditor']))
  )
);

create policy land_docs_upload_case_access on storage.objects for insert to authenticated
with check (
  bucket_id = 'land-service-documents'
  and array_length(storage.foldername(name),1) = 3
  and (storage.foldername(name))[3] = (select auth.uid())::text
  and exists (
    select 1 from public.applications a
    where a.id::text = (storage.foldername(name))[2]
      and a.organization_id::text = (storage.foldername(name))[1]
      and (a.applicant_user_id = (select auth.uid())
        or private.has_org_role(a.organization_id, array['owner','admin','officer','reviewer']))
  )
);

comment on table public.application_documents is
  'Private supporting-document metadata for administrative case workflows. Not proof of title or ownership.';
