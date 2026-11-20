-- Sesión opaca del admin. El id va firmado en la cookie. Ver modernization-plan/05-autenticacion.md.
CREATE TABLE IF NOT EXISTS sessions (
  id text PRIMARY KEY,
  admin_id text NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  expires_at text NOT NULL
);
