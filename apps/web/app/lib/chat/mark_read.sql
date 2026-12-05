-- Read up to :last_read_id. Never moves back: a stale tab reporting an older
-- position must not undo what another device has read since.
insert into read_state (user_id, last_read_id)
values (:user_id, :last_read_id)
on conflict (user_id) do update
set last_read_id = max(last_read_id, excluded.last_read_id)
