-- Keep case assignment and scheduling metadata writable only through the validated RPC or database scheduler.
revoke update (assigned_user_id, assigned_at, due_at, escalation_level, last_escalated_at)
on table public.applications from authenticated;
