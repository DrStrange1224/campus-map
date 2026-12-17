-- Расширение профиля для FR-03/FR-04: активность показывается только
-- при включённой настройке приватности show_activity.

ALTER TABLE users ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
