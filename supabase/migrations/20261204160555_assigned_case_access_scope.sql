-- Ensure Officers and Reviewers can only read cases assigned to their own accounts.
-- Owners, Administrators and Auditors keep workspace-wide read access.

drop policy if exists applications_read_applicant_or_staff on public.applications;
create policy applications_read_applicant_or_staff on public.applications
for select to authenticated
using (
  applicant_user_id=(select auth.uid())
  or private.has_org_role(organization_id,array['owner','admin','auditor']::text[])
  or (assigned_user_id=(select auth.uid()) and private.has_org_role(organization_id,array['officer','reviewer']::text[]))
);

drop policy if exists events_read_applicant_or_staff on public.application_events;
create policy events_read_applicant_or_staff on public.application_events
for select to authenticated
using (
  private.has_org_role(organization_id,array['owner','admin','auditor']::text[])
  or exists(select 1 from public.applications a where a.id=application_events.application_id and a.applicant_user_id=(select auth.uid()))
  or exists(select 1 from public.applications a where a.id=application_events.application_id and a.assigned_user_id=(select auth.uid()) and private.has_org_role(a.organization_id,array['officer','reviewer']::text[]))
);

drop policy if exists application_documents_read_applicant_or_staff on public.application_documents;
create policy application_documents_read_applicant_or_staff on public.application_documents
for select to authenticated
using (
  exists(select 1 from public.applications a where a.id=application_documents.application_id and (
    a.applicant_user_id=(select auth.uid())
    or private.has_org_role(a.organization_id,array['owner','admin','auditor']::text[])
    or (a.assigned_user_id=(select auth.uid()) and private.has_org_role(a.organization_id,array['officer','reviewer']::text[]))
  ))
);

drop policy if exists application_documents_insert_uploader on public.application_documents;
create policy application_documents_insert_uploader on public.application_documents
for insert to authenticated
with check (
  uploaded_by=(select auth.uid()) and status='pending' and reviewed_by is null and reviewed_at is null
  and exists(select 1 from public.applications a where a.id=application_documents.application_id and a.organization_id=application_documents.organization_id and (
    a.applicant_user_id=(select auth.uid())
    or private.has_org_role(a.organization_id,array['owner','admin']::text[])
    or (a.assigned_user_id=(select auth.uid()) and private.has_org_role(a.organization_id,array['officer','reviewer']::text[]))
  ))
);

drop policy if exists application_documents_review_staff on public.application_documents;
create policy application_documents_review_staff on public.application_documents
for update to authenticated
using (
  private.has_org_role(organization_id,array['owner','admin']::text[])
  or exists(select 1 from public.applications a where a.id=application_documents.application_id and a.assigned_user_id=(select auth.uid()) and private.has_org_role(a.organization_id,array['officer','reviewer']::text[]))
)
with check (
  (private.has_org_role(organization_id,array['owner','admin']::text[])
   or exists(select 1 from public.applications a where a.id=application_documents.application_id and a.assigned_user_id=(select auth.uid()) and private.has_org_role(a.organization_id,array['officer','reviewer']::text[])))
  and ((status='pending' and reviewed_by is null and reviewed_at is null)
       or (status in ('verified','rejected') and reviewed_by=(select auth.uid()) and reviewed_at is not null))
);

drop policy if exists land_docs_read_case_access on storage.objects;
create policy land_docs_read_case_access on storage.objects
for select to authenticated
using (
  bucket_id='land-service-documents' and array_length(storage.foldername(name),1)=3
  and exists(select 1 from public.applications a
    where a.id::text=(storage.foldername(objects.name))[2]
      and a.organization_id::text=(storage.foldername(objects.name))[1]
      and (a.applicant_user_id=(select auth.uid())
        or private.has_org_role(a.organization_id,array['owner','admin','auditor']::text[])
        or (a.assigned_user_id=(select auth.uid()) and private.has_org_role(a.organization_id,array['officer','reviewer']::text[]))
      ))
);

drop policy if exists land_docs_upload_case_access on storage.objects;
create policy land_docs_upload_case_access on storage.objects
for insert to authenticated
with check (
  bucket_id='land-service-documents' and array_length(storage.foldername(name),1)=3
  and (storage.foldername(name))[3]=(select auth.uid())::text
  and exists(select 1 from public.applications a
    where a.id::text=(storage.foldername(objects.name))[2]
      and a.organization_id::text=(storage.foldername(objects.name))[1]
      and (a.applicant_user_id=(select auth.uid())
        or private.has_org_role(a.organization_id,array['owner','admin']::text[])
        or (a.assigned_user_id=(select auth.uid()) and private.has_org_role(a.organization_id,array['officer','reviewer']::text[]))
      ))
);
