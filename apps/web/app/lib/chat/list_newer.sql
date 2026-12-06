-- What arrived after :after — the newest message already loaded — oldest
-- first, so it appends as it comes.
select id, user_id, body, created_at
from messages
where id > :after
order by id
limit :limit
