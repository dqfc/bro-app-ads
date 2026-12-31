-- Ids are ad<n> and music<n>, given out by the server. Numbers are never reused, because
-- browsers and Cloudflare may still have a deleted file cached under its old address.
ALTER TABLE items ADD COLUMN original TEXT;
UPDATE items SET original = name;
CREATE TABLE counters (prefix TEXT PRIMARY KEY, last INTEGER NOT NULL);
INSERT INTO counters (prefix, last) VALUES ('ad', 10), ('music', 1);
UPDATE items SET id = 'music1' WHERE id = 'bg';
