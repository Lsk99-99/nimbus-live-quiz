ALTER TABLE quiz_session
    ADD COLUMN timer_seconds INT NOT NULL DEFAULT 60 CHECK (timer_seconds IN (60, 120));

CREATE UNIQUE INDEX uq_player_session_lower_name ON player (session_id, lower(display_name));
