-- Preserve project evidence as an auditable record.
-- Client roles can upload and read authorised evidence but cannot delete metadata or Storage objects.
-- Corrections should be recorded as a superseding upload with an explanatory note.

begin;

drop policy if exists project_evidence_delete_project_manager on public.project_evidence;
drop policy if exists landdesk_project_evidence_delete on storage.objects;

commit;
