-- Начальная схема Campus Map по ER-диаграмме lab2.md.
-- Точки хранятся как geography(Point, 4326), контуры корпусов — geometry(Polygon, 4326).

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username varchar(32) NOT NULL UNIQUE,
  password_hash text NOT NULL,
  display_name varchar(50) NOT NULL,
  faculty text,
  course smallint CHECK (course IS NULL OR course > 0),
  avatar_url text,
  role text NOT NULL DEFAULT 'student'
    CHECK (role IN ('student', 'moderator', 'official', 'admin')),
  privacy_settings jsonb NOT NULL DEFAULT
    '{"show_faculty": false, "show_course": false, "show_activity": false}'::jsonb,
  is_blocked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_username_lowercase CHECK (username = lower(username))
);

CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX sessions_user_id_idx ON sessions(user_id);
CREATE INDEX sessions_expires_at_idx ON sessions(expires_at);

CREATE TABLE buildings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  address text NOT NULL,
  outline geometry(Polygon, 4326) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX buildings_outline_gist_idx ON buildings USING gist(outline);
CREATE INDEX buildings_name_trgm_idx ON buildings USING gin(name gin_trgm_ops);
CREATE TRIGGER buildings_set_updated_at
BEFORE UPDATE ON buildings
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE floors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  level integer NOT NULL,
  plan_url text,
  CONSTRAINT floors_building_level_unique UNIQUE (building_id, level)
);

CREATE TABLE rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  floor_id uuid NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
  number text NOT NULL,
  name text NOT NULL,
  location geography(Point, 4326) NOT NULL,
  CONSTRAINT rooms_floor_number_unique UNIQUE (floor_id, number)
);

CREATE INDEX rooms_location_gist_idx ON rooms USING gist(location);
CREATE INDEX rooms_number_trgm_idx ON rooms USING gin(number gin_trgm_ops);
CREATE INDEX rooms_name_trgm_idx ON rooms USING gin(name gin_trgm_ops);

CREATE TABLE pois (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id uuid REFERENCES buildings(id) ON DELETE SET NULL,
  floor_id uuid REFERENCES floors(id) ON DELETE SET NULL,
  name text NOT NULL,
  category text NOT NULL,
  location geography(Point, 4326) NOT NULL
);

CREATE INDEX pois_location_gist_idx ON pois USING gist(location);
CREATE INDEX pois_category_idx ON pois(category);
CREATE INDEX pois_name_trgm_idx ON pois USING gin(name gin_trgm_ops);

CREATE TABLE markers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('event', 'question', 'incident', 'announcement')),
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 2000),
  location geography(Point, 4326) NOT NULL,
  status text NOT NULL DEFAULT 'published'
    CHECK (status IN ('published', 'hidden', 'deleted')),
  event_starts_at timestamptz,
  question_deadline timestamptz,
  incident_is_dangerous boolean,
  resolved_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT markers_type_fields_check CHECK (
    (type = 'event' AND event_starts_at IS NOT NULL
      AND question_deadline IS NULL AND incident_is_dangerous IS NULL)
    OR (type = 'question' AND question_deadline IS NOT NULL
      AND event_starts_at IS NULL AND incident_is_dangerous IS NULL)
    OR (type = 'incident' AND incident_is_dangerous IS NOT NULL
      AND event_starts_at IS NULL AND question_deadline IS NULL)
    OR (type = 'announcement' AND event_starts_at IS NULL
      AND question_deadline IS NULL AND incident_is_dangerous IS NULL)
  )
);

CREATE INDEX markers_location_gist_idx ON markers USING gist(location);
CREATE INDEX markers_created_at_idx ON markers(created_at DESC);
CREATE INDEX markers_status_expires_idx ON markers(status, expires_at);
CREATE INDEX markers_author_id_idx ON markers(author_id);
CREATE INDEX markers_type_idx ON markers(type);
CREATE TRIGGER markers_set_updated_at
BEFORE UPDATE ON markers
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE marker_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  marker_id uuid NOT NULL REFERENCES markers(id) ON DELETE CASCADE,
  storage_key text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX marker_photos_marker_id_idx ON marker_photos(marker_id);

CREATE TABLE marker_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  marker_id uuid NOT NULL REFERENCES markers(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT marker_votes_marker_user_unique UNIQUE (marker_id, user_id)
);

CREATE INDEX marker_votes_marker_id_idx ON marker_votes(marker_id);

CREATE TABLE comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  marker_id uuid NOT NULL REFERENCES markers(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES comments(id) ON DELETE SET NULL,
  text text NOT NULL CHECK (char_length(text) BETWEEN 1 AND 1000),
  status text NOT NULL DEFAULT 'published'
    CHECK (status IN ('published', 'hidden', 'deleted')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX comments_marker_created_idx ON comments(marker_id, created_at);
CREATE INDEX comments_parent_id_idx ON comments(parent_id);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  type text NOT NULL CHECK (type IN ('mention', 'reply', 'moderation')),
  marker_id uuid REFERENCES markers(id) ON DELETE SET NULL,
  comment_id uuid REFERENCES comments(id) ON DELETE SET NULL,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX notifications_user_created_idx ON notifications(user_id, created_at DESC);
CREATE INDEX notifications_unread_idx ON notifications(user_id, is_read) WHERE is_read = false;

CREATE TABLE reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  marker_id uuid REFERENCES markers(id) ON DELETE CASCADE,
  comment_id uuid REFERENCES comments(id) ON DELETE CASCADE,
  reason text NOT NULL
    CHECK (reason IN ('spam', 'abuse', 'misinformation', 'forbidden', 'other')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'resolved', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reports_exactly_one_target CHECK (
    (marker_id IS NOT NULL)::int + (comment_id IS NOT NULL)::int = 1
  )
);

CREATE UNIQUE INDEX reports_reporter_marker_unique
  ON reports(reporter_id, marker_id) WHERE marker_id IS NOT NULL;
CREATE UNIQUE INDEX reports_reporter_comment_unique
  ON reports(reporter_id, comment_id) WHERE comment_id IS NOT NULL;
CREATE INDEX reports_status_created_idx ON reports(status, created_at);

CREATE TABLE moderation_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  moderator_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  report_id uuid REFERENCES reports(id) ON DELETE SET NULL,
  target_type text NOT NULL CHECK (target_type IN ('marker', 'comment', 'user')),
  target_id uuid NOT NULL,
  action text NOT NULL
    CHECK (action IN ('approve', 'hide', 'delete', 'block', 'unblock')),
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX moderation_actions_created_idx ON moderation_actions(created_at DESC);
CREATE INDEX moderation_actions_target_idx ON moderation_actions(target_type, target_id);

-- Аудит-лог модерации append-only: записи нельзя изменять или удалять (NFR-05).
CREATE OR REPLACE FUNCTION prevent_moderation_action_mutation()
RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'moderation_actions is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER moderation_actions_append_only
BEFORE UPDATE OR DELETE ON moderation_actions
FOR EACH ROW EXECUTE FUNCTION prevent_moderation_action_mutation();
