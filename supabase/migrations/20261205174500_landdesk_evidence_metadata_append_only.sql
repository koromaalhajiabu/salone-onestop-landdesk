-- Evidence metadata is append-only for authenticated project users.
-- Upload and read access remain controlled by the existing project-scoped RLS policies.
-- No authenticated evidence-deletion workflow exists in the application.
REVOKE DELETE ON TABLE public.project_evidence FROM authenticated;
