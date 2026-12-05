-- A page of the history, newest first, older than :before — the id of the
-- oldest message already loaded. The first page passes a value above every id.
select id, user_id, body, created_at
from messages
where id < :before
order by id desc
limit :limit
