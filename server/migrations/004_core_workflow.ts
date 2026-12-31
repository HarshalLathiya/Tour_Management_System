/**
 * Enrolment, tour lifecycle, incident timeline, daily reports, notifications and password resets.
 */
const up = `
  -- Users: contact details and a counter that invalidates issued tokens when bumped
  ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(30);
  ALTER TABLE users ADD COLUMN IF NOT EXISTS emergency_contact_name VARCHAR(255);
  ALTER TABLE users ADD COLUMN IF NOT EXISTS emergency_contact_phone VARCHAR(30);
  ALTER TABLE users ADD COLUMN IF NOT EXISTS health_notes TEXT;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INT NOT NULL DEFAULT 0;

  -- Tours: draft state, capacity and archiving
  ALTER TABLE tours DROP CONSTRAINT IF EXISTS tours_status_check;
  ALTER TABLE tours ADD CONSTRAINT tours_status_check
    CHECK (status IN ('draft', 'planned', 'ongoing', 'completed', 'cancelled'));
  ALTER TABLE tours ALTER COLUMN status SET DEFAULT 'draft';
  ALTER TABLE tours ADD COLUMN IF NOT EXISTS starting_point VARCHAR(255);
  ALTER TABLE tours ADD COLUMN IF NOT EXISTS planned_participants INT CHECK (planned_participants > 0);
  ALTER TABLE tours ADD COLUMN IF NOT EXISTS max_participants INT CHECK (max_participants > 0);
  ALTER TABLE tours ADD COLUMN IF NOT EXISTS published_at TIMESTAMP;
  ALTER TABLE tours ADD COLUMN IF NOT EXISTS archived_at TIMESTAMP;

  CREATE TABLE IF NOT EXISTS tour_participants (
    id SERIAL PRIMARY KEY,
    tour_id INT NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status VARCHAR(10) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'removed')),
    added_by INT REFERENCES users(id) ON DELETE SET NULL,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_tour_participant UNIQUE (tour_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_tour_participants_user ON tour_participants(user_id, status);

  -- Anyone who already has attendance on a tour was on that tour
  INSERT INTO tour_participants (tour_id, user_id)
    SELECT DISTINCT a.tour_id, a.user_id
    FROM attendance a JOIN users u ON u.id = a.user_id AND u.role = 'tourist'
    WHERE a.tour_id IS NOT NULL
  ON CONFLICT DO NOTHING;

  -- Attendance: one record per person, day and checkpoint
  ALTER TABLE attendance ADD COLUMN IF NOT EXISTS override_reason TEXT;
  DO $$
  BEGIN
    IF EXISTS (
      SELECT 1 FROM attendance
      GROUP BY tour_id, user_id, date, COALESCE(checkpoint_id, 0) HAVING COUNT(*) > 1
    ) THEN
      RAISE EXCEPTION 'Duplicate attendance records exist. Resolve them before running migration 004.';
    END IF;
  END $$;
  CREATE UNIQUE INDEX IF NOT EXISTS unique_attendance_entry
    ON attendance (tour_id, user_id, date, COALESCE(checkpoint_id, 0));

  -- Records lock after 24h unless an admin override is active in the current transaction
  CREATE OR REPLACE FUNCTION prevent_attendance_update_after_24h()
  RETURNS TRIGGER AS $$
  BEGIN
    IF (CURRENT_TIMESTAMP - OLD.created_at) > INTERVAL '24 hours'
       AND COALESCE(current_setting('app.attendance_override', true), '') <> 'on' THEN
      RAISE EXCEPTION 'Cannot modify attendance record after 24 hours. Record created at: %', OLD.created_at;
    END IF;
    RETURN NEW;
  END;
  $$ LANGUAGE plpgsql;

  -- Incidents: 'IN_PROGRESS' (11 characters) did not fit in the original VARCHAR(10)
  ALTER TABLE incidents ALTER COLUMN status TYPE VARCHAR(20);
  ALTER TABLE incidents ADD COLUMN IF NOT EXISTS resolved_by INT REFERENCES users(id) ON DELETE SET NULL;
  ALTER TABLE incidents ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP;
  ALTER TABLE incidents ADD COLUMN IF NOT EXISTS escalated_at TIMESTAMP;

  CREATE TABLE IF NOT EXISTS incident_timeline (
    id SERIAL PRIMARY KEY,
    incident_id INT NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    user_id INT REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(20) NOT NULL CHECK (action IN ('REPORTED', 'RESPONDED', 'ESCALATED', 'RESOLVED')),
    note TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_incident_timeline ON incident_timeline(incident_id, created_at);

  CREATE TABLE IF NOT EXISTS daily_reports (
    id SERIAL PRIMARY KEY,
    tour_id INT NOT NULL REFERENCES tours(id) ON DELETE CASCADE,
    author_id INT REFERENCES users(id) ON DELETE SET NULL,
    report_date DATE NOT NULL,
    summary TEXT NOT NULL,
    issues TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_daily_report UNIQUE (tour_id, report_date)
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    severity VARCHAR(10) NOT NULL DEFAULT 'LOW',
    tour_id INT REFERENCES tours(id) ON DELETE CASCADE,
    read_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  ALTER TABLE announcements ADD COLUMN IF NOT EXISTS created_by INT REFERENCES users(id) ON DELETE SET NULL;
  ALTER TABLE expenses ADD COLUMN IF NOT EXISTS created_by INT REFERENCES users(id) ON DELETE SET NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS unique_budget_per_tour ON budgets(tour_id);
`;

const down = `
  DROP INDEX IF EXISTS unique_budget_per_tour;
  ALTER TABLE expenses DROP COLUMN IF EXISTS created_by;
  ALTER TABLE announcements DROP COLUMN IF EXISTS created_by;
  DROP TABLE IF EXISTS password_reset_tokens, notifications, daily_reports, incident_timeline;

  UPDATE incidents SET status = 'OPEN' WHERE status = 'IN_PROGRESS';
  ALTER TABLE incidents DROP COLUMN IF EXISTS escalated_at;
  ALTER TABLE incidents DROP COLUMN IF EXISTS resolved_at;
  ALTER TABLE incidents DROP COLUMN IF EXISTS resolved_by;
  ALTER TABLE incidents ALTER COLUMN status TYPE VARCHAR(10);

  DROP INDEX IF EXISTS unique_attendance_entry;
  ALTER TABLE attendance DROP COLUMN IF EXISTS override_reason;
  DROP TABLE IF EXISTS tour_participants;

  UPDATE tours SET status = 'planned' WHERE status = 'draft';
  ALTER TABLE tours DROP CONSTRAINT IF EXISTS tours_status_check;
  ALTER TABLE tours ADD CONSTRAINT tours_status_check
    CHECK (status IN ('planned', 'ongoing', 'completed', 'cancelled'));
  ALTER TABLE tours ALTER COLUMN status SET DEFAULT 'planned';
  ALTER TABLE tours DROP COLUMN IF EXISTS archived_at;
  ALTER TABLE tours DROP COLUMN IF EXISTS published_at;
  ALTER TABLE tours DROP COLUMN IF EXISTS max_participants;
  ALTER TABLE tours DROP COLUMN IF EXISTS planned_participants;
  ALTER TABLE tours DROP COLUMN IF EXISTS starting_point;

  ALTER TABLE users DROP COLUMN IF EXISTS token_version;
  ALTER TABLE users DROP COLUMN IF EXISTS health_notes;
  ALTER TABLE users DROP COLUMN IF EXISTS emergency_contact_phone;
  ALTER TABLE users DROP COLUMN IF EXISTS emergency_contact_name;
  ALTER TABLE users DROP COLUMN IF EXISTS phone;
`;

export { up, down };
