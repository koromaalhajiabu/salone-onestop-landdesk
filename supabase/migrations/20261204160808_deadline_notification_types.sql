alter table public.user_notifications
  drop constraint if exists user_notifications_notification_type_check;

alter table public.user_notifications
  add constraint user_notifications_notification_type_check
  check (notification_type = any(array[
    'case_submitted',
    'case_status_changed',
    'document_uploaded',
    'document_reviewed',
    'case_assigned',
    'case_timeline_updated',
    'case_deadline_approaching',
    'case_overdue'
  ]::text[]));
