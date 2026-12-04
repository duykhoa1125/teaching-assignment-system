-- AUTH-01: strict user_account contract (email nullable until 1-time user link, 1-time username change, system roles).
ALTER TABLE user_account ADD COLUMN IF NOT EXISTS email VARCHAR(255);
ALTER TABLE user_account ADD COLUMN IF NOT EXISTS email_linked_at TIMESTAMPTZ;
ALTER TABLE user_account ADD COLUMN IF NOT EXISTS username_changed_at TIMESTAMPTZ;
ALTER TABLE user_account ADD COLUMN IF NOT EXISTS display_name VARCHAR(150);
ALTER TABLE user_account ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE user_account ADD COLUMN IF NOT EXISTS password_updated_at TIMESTAMPTZ;

DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='user_account'::regclass AND conname='ck_tass_user_account_status') THEN
  ALTER TABLE user_account ADD CONSTRAINT ck_tass_user_account_status
   CHECK (status IN ('ACTIVE','LOCKED','DISABLED'));
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='user_account'::regclass AND conname='ck_tass_user_account_login_name') THEN
  ALTER TABLE user_account ADD CONSTRAINT ck_tass_user_account_login_name
   CHECK (btrim(login_name) <> '' AND login_name = lower(btrim(login_name)) AND login_name ~ '^[a-z0-9._-]+$');
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='user_account'::regclass AND conname='ck_tass_user_account_email') THEN
  ALTER TABLE user_account ADD CONSTRAINT ck_tass_user_account_email
   CHECK (email IS NULL OR (btrim(email) <> '' AND email = lower(btrim(email)) AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'));
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='user_account'::regclass AND conname='ck_tass_user_account_email_link_pair') THEN
  ALTER TABLE user_account ADD CONSTRAINT ck_tass_user_account_email_link_pair
   CHECK ((email IS NULL AND email_linked_at IS NULL) OR (email IS NOT NULL AND email_linked_at IS NOT NULL));
 END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='user_account'::regclass AND conname='ck_tass_user_account_display_name') THEN
  ALTER TABLE user_account ADD CONSTRAINT ck_tass_user_account_display_name
   CHECK (display_name IS NULL OR (btrim(display_name) <> '' AND display_name = btrim(display_name)));
 END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_account_login_name_ci ON user_account (lower(login_name));
CREATE UNIQUE INDEX IF NOT EXISTS uq_user_account_email_ci ON user_account (lower(email)) WHERE email IS NOT NULL;

CREATE OR REPLACE FUNCTION tass_guard_user_account_identity() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.email IS NOT NULL AND (NEW.email IS DISTINCT FROM OLD.email OR NEW.email_linked_at IS DISTINCT FROM OLD.email_linked_at) THEN
  RAISE EXCEPTION 'USER_EMAIL_IMMUTABLE: linked email cannot be changed or removed' USING ERRCODE='23514';
 END IF;
 IF OLD.username_changed_at IS NOT NULL AND (NEW.login_name IS DISTINCT FROM OLD.login_name OR NEW.username_changed_at IS DISTINCT FROM OLD.username_changed_at) THEN
  RAISE EXCEPTION 'USER_USERNAME_ALREADY_CHANGED: login_name can only be changed once' USING ERRCODE='23514';
 END IF;
 IF OLD.username_changed_at IS NULL AND NEW.login_name IS DISTINCT FROM OLD.login_name AND NEW.username_changed_at IS NULL THEN
  RAISE EXCEPTION 'USER_USERNAME_CHANGE_AUDIT_REQUIRED: changing login_name must set username_changed_at' USING ERRCODE='23514';
 END IF;
 IF OLD.username_changed_at IS NULL AND NEW.login_name IS NOT DISTINCT FROM OLD.login_name AND NEW.username_changed_at IS NOT NULL THEN
  RAISE EXCEPTION 'USER_USERNAME_CHANGE_INVALID: username_changed_at can only be set when login_name changes' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS b_user_account_identity_immutable ON user_account;
CREATE TRIGGER b_user_account_identity_immutable
 BEFORE UPDATE ON user_account
 FOR EACH ROW EXECUTE FUNCTION tass_guard_user_account_identity();

SELECT setval(
 pg_get_serial_sequence('role', 'id'),
 GREATEST(COALESCE((SELECT MAX(id) FROM role), 0), 1),
 (SELECT COUNT(*) > 0 FROM role)
);

INSERT INTO role (role_code, name) VALUES
 ('ACADEMIC_MANAGER', 'Quản lý chuyên môn'),
 ('TEACHER', 'Giáo viên'),
 ('ADMINISTRATOR', 'Quản trị viên')
ON CONFLICT (role_code) DO NOTHING;
