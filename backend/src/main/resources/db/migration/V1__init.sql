CREATE TABLE admin (
    id            BIGSERIAL PRIMARY KEY,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE quiz (
    id            BIGSERIAL PRIMARY KEY,
    admin_id      BIGINT NOT NULL REFERENCES admin(id) ON DELETE CASCADE,
    title         VARCHAR(200) NOT NULL,
    timer_seconds INT NOT NULL CHECK (timer_seconds IN (60, 120)),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_quiz_admin ON quiz(admin_id);

CREATE TABLE question (
    id            BIGSERIAL PRIMARY KEY,
    quiz_id       BIGINT NOT NULL REFERENCES quiz(id) ON DELETE CASCADE,
    external_id   VARCHAR(64) NOT NULL,
    position      INT NOT NULL,
    text          TEXT NOT NULL,
    options       JSONB NOT NULL,
    correct_index INT NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
    UNIQUE (quiz_id, external_id),
    UNIQUE (quiz_id, position)
);

CREATE TABLE quiz_session (
    id                BIGSERIAL PRIMARY KEY,
    quiz_id           BIGINT NOT NULL REFERENCES quiz(id) ON DELETE CASCADE,
    join_code         VARCHAR(12) NOT NULL UNIQUE,
    status            VARCHAR(20) NOT NULL DEFAULT 'LOBBY'
                      CHECK (status IN ('LOBBY','QUESTION_ACTIVE','QUESTION_COMPLETED','FINISHED')),
    current_position  INT NOT NULL DEFAULT -1,
    question_started_at TIMESTAMPTZ,
    question_deadline   TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_session_quiz ON quiz_session(quiz_id);

CREATE TABLE player (
    id           BIGSERIAL PRIMARY KEY,
    session_id   BIGINT NOT NULL REFERENCES quiz_session(id) ON DELETE CASCADE,
    display_name VARCHAR(30) NOT NULL,
    token_hash   VARCHAR(64) NOT NULL UNIQUE,
    joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (session_id, display_name)
);
CREATE INDEX idx_player_session ON player(session_id);

CREATE TABLE player_answer (
    id           BIGSERIAL PRIMARY KEY,
    player_id    BIGINT NOT NULL REFERENCES player(id) ON DELETE CASCADE,
    question_id  BIGINT NOT NULL REFERENCES question(id) ON DELETE CASCADE,
    option_index INT NOT NULL CHECK (option_index BETWEEN 0 AND 3),
    response_ms  BIGINT NOT NULL CHECK (response_ms >= 0),
    points       INT NOT NULL DEFAULT 0,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (player_id, question_id)
);
CREATE INDEX idx_answer_question ON player_answer(question_id);
