-- Hide cleared items without deleting delivery history or changing message records.
ALTER TABLE public.notification_log ADD COLUMN IF NOT EXISTS cleared_at timestamptz;
