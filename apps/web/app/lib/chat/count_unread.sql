-- Messages from others after :after — the reader's own never count as unread.
select count(*) as unread
from messages
where id > :after and user_id <> :user_id
