-- builtin = 1: the file ships with the worker. Otherwise it is in KV under its id.
CREATE TABLE items (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('image', 'video', 'music')),
  ext TEXT NOT NULL,
  name TEXT NOT NULL,
  size INTEGER NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  builtin INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL
);
INSERT INTO items (id, kind, ext, name, size, enabled, builtin, created) VALUES
  ('ad1', 'video', 'mp4', 'ad1.mp4', 5578157, 1, 1, 0),
  ('ad2', 'video', 'mp4', 'ad2.mp4', 1264661, 1, 1, 1),
  ('ad3', 'video', 'mp4', 'ad3.mp4', 401598, 1, 1, 2),
  ('ad4', 'video', 'mp4', 'ad4.mp4', 3378844, 1, 1, 3),
  ('ad5', 'image', 'png', 'ad5.png', 798158, 1, 1, 4),
  ('ad6', 'image', 'png', 'ad6.png', 1888733, 1, 1, 5),
  ('ad7', 'image', 'png', 'ad7.png', 581827, 1, 1, 6),
  ('ad8', 'image', 'png', 'ad8.png', 1682354, 1, 1, 7),
  ('ad9', 'image', 'png', 'ad9.png', 2046192, 1, 1, 8),
  ('ad10', 'image', 'png', 'ad10.png', 1564573, 1, 1, 9),
  ('bg', 'music', 'mp3', 'bg.mp3', 720621, 1, 1, 10);
