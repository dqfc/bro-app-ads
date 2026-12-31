-- Every file is in KV now.
ALTER TABLE items DROP COLUMN builtin;
ALTER TABLE items DROP COLUMN name;
