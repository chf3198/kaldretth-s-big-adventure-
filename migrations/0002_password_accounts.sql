-- Email + password accounts (fallback sign-in).
-- OAuth users keep email and password_hash NULL; nothing changes for them.
-- Password accounts use provider = 'password' and a random provider_sub_hash
-- (never derived from the email or password), so the existing NOT NULL/UNIQUE
-- constraints stay as they are and no table rebuild is needed.
ALTER TABLE users ADD COLUMN email TEXT;
ALTER TABLE users ADD COLUMN password_hash TEXT;

-- One account per email address (stored lowercase). OAuth rows have NULL email.
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email) WHERE email IS NOT NULL;
