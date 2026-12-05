insert into messages (user_id, body)
values (:user_id, :body)
returning id, user_id, body, created_at
