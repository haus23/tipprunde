-- The chat's own database, apart from the domain database on purpose
-- (docs/decisions/01-chat.md). STRICT tables, so SQLite enforces the types
-- Reylo infers.

-- One row per message. The id doubles as the cursor for loading older pages
-- and as the bound of "read up to" — AUTOINCREMENT, so an id is never reused.
create table messages (
  id integer primary key autoincrement,
  -- users.id in the domain database, by value: no foreign key across
  -- databases. Names come from there at read time, never copied in here.
  user_id integer not null,
  body text not null check (length(body) between 1 and 2000),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;

-- How far each logged-in player has read: the unread badge and the "Neu"
-- line, the same on every device. Readers without a login keep theirs in the
-- browser.
create table read_state (
  user_id integer primary key,
  last_read_id integer not null
) strict;
