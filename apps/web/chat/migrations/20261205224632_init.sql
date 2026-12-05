create table messages (
  id integer primary key autoincrement,
  -- users.id in the domain database, by value: no foreign key across
  -- databases. Names come from there at read time, never copied in here.
  user_id integer not null,
  body text not null check (length(body) between 1 and 2000),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) strict;
create table read_state (
  user_id integer primary key,
  last_read_id integer not null
) strict;
