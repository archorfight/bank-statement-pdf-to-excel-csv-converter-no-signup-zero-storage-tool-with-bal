-- The contact inbox table is the platform's (backend contract: the owner's
-- Studio reads production's rows directly): columns (id, path, payload,
-- created_at), id "msg_" + 16 lowercase hex, payload a JSON object holding
-- name, email and message, created_at an ISO timestamp. Migration 0001 created
-- the site's own variant (email, message, page, status columns), which the
-- platform inbox cannot read. Rebuild to the contract, keeping the rows
-- already stored by folding them into the payload shape.
CREATE TABLE shipsite_contact_messages_v2 (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);
INSERT INTO shipsite_contact_messages_v2 (id, path, payload, created_at)
SELECT
  id,
  COALESCE(page, '/contact/'),
  json_object('name', '', 'email', COALESCE(email, ''), 'message', COALESCE(message, '')),
  COALESCE(created_at, '')
FROM shipsite_contact_messages;
DROP TABLE shipsite_contact_messages;
ALTER TABLE shipsite_contact_messages_v2 RENAME TO shipsite_contact_messages;
