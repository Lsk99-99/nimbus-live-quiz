# NIMBUS Live Quiz

Real-time multiplayer quiz for NIMBUS BUILDATHON 2.0 (AWS Student Builder Group, RGUKT Ongole).
React + TypeScript + Vite + Tailwind | Java 21 + Spring Boot (Security, WebSocket/STOMP) | PostgreSQL | AWS S3 + EC2.

Admin Login: http://3.27.48.55/admin/login
Email: admin@nimbus.com
Password: nimbus@2026

## Run locally
You need Java 21, Maven, Node 22 and a PostgreSQL 14+ database. **Docker is optional.**

1. Database, pick one:
   - *Docker:* `docker compose up -d` (starts PostgreSQL with the defaults below).
   - *No Docker:* install PostgreSQL from postgresql.org (or `winget install PostgreSQL.PostgreSQL` / `brew install postgresql@16` / `sudo apt install postgresql`), then create the database:
     `psql -U postgres -c "CREATE USER livequiz WITH PASSWORD 'devpass';" -c "CREATE DATABASE livequiz OWNER livequiz;"`
   - *No install at all:* create a free PostgreSQL database on Neon or Supabase and set `DB_URL` (JDBC form, e.g. `jdbc:postgresql://HOST/DB?sslmode=require`), `DB_USER`, `DB_PASSWORD`.
2. Environment variables (PowerShell: `$env:NAME="value"`; bash: `export NAME=value`):
   `DB_PASSWORD=devpass`, `JWT_SECRET=<32+ random characters>`, `ADMIN_EMAIL=you@example.com`, `ADMIN_PASSWORD=<10+ chars>`
3. `cd backend && mvn spring-boot:run` (API + WebSocket on :8080; tables are created automatically)
4. `cd frontend && npm install && npm run dev` (UI on :5173, proxies /api and /ws)
Admin: http://localhost:5173/admin/login - Players: scan the QR / open `/j/<CODE>`.

## Tests
- `cd backend && mvn test` - unit tests (scoring, ranking, question-bank parsing) and `GameFlowTest`
  (full REST game against real PostgreSQL). Without Docker, point it at a throwaway local database:
  `TEST_DB_URL=jdbc:postgresql://localhost:5432/livequiz_test TEST_DB_USER=postgres TEST_DB_PASSWORD=... mvn test`
  (create `livequiz_test` first). With Docker and no `TEST_DB_URL`, it starts PostgreSQL itself.
- `cd frontend && npm run typecheck && npm run build`
- Load + invariant check against a running server: `loadtest/simulate.mjs` (see the file header).

## Design decisions
- **Server-authoritative**: the backend picks the question start and deadline, validates every answer and computes every score. Clients only send an option index.
- **Answers never leak**: player payloads have no correct-answer field; it is only sent after the question closes.
- **Timer**: one `QUESTION_STARTED` carries `deadlineMs` + `serverNowMs`; browsers count down locally. A server timer closes the question at the deadline; it also closes early once every *connected* player has answered.
- **Concurrency**: each game session row is locked during start/next/answer/complete, `UNIQUE(player_id, question_id)` is the last line of defence against duplicate answers, and completion is idempotent.
- **Answers are submitted over REST** (`POST /api/play/answer`) rather than a WebSocket frame, to get a definite per-answer success/error response. WebSocket is used for all live updates, and clients cannot send frames.
- **Tie-break**: equal scores rank by lower total answer time; an unanswered question counts as the full time limit so skipping can't win a tie. Players equal on both share a rank.
- **Join**: allowed only while the game is in the lobby. Reconnecting uses a stored player token and always refetches full state. A finished game's code stops accepting players.
- **Rate limits** are per IP; join is generous (600/min) because a whole venue shares one NAT address.
- Question edits are locked once a quiz has a game, so recorded results can't change under you.

## Team split
Dev 1: `frontend/`. Dev 2: `backend/`, `deploy/`. Shared: the REST/event contract below and `loadtest/`.
Use one feature branch per change (`feat/...`), PRs reviewed by the other developer, squash-merge to `main`.

## Contract
REST: `POST /api/admin/login`, `GET|POST /api/admin/quizzes`, `POST /api/admin/quizzes/{id}/questions[/validate]`,
`GET .../questions`, `POST .../sessions`, `GET /api/admin/sessions/{id}`, `POST .../start|next|finish`,
`GET /api/sessions/{code}`, `POST /api/join`, `GET /api/play/state`, `POST /api/play/answer`.
STOMP (`/ws`): topics `/topic/session/{code}` (public), `/topic/session/{code}/admin`, `/user/queue/events`.
Events: PLAYER_JOINED, PLAYER_DISCONNECTED, GAME_STARTED, QUESTION_STARTED, TIMER_UPDATED (sent on reconnect only),
ANSWER_SUBMITTED (admin), QUESTION_COMPLETED, LEADERBOARD_UPDATED, NEXT_QUESTION, GAME_FINISHED, plus per-player PLAYER_RESULT / PLAYER_FINAL.

## Winners history and player record
- **Players** have no accounts, so each phone keeps its own record (games, wins, best rank) in the browser. It shows on the join page and the final screen, and it resets if the player clears browser data or switches device.
- **Admins** get `/admin/history` (button "Winners" on the dashboard): finished games with their top three, plus a hall of fame counted by display name. It is computed from the existing answer data, so no extra tables or migrations are needed. Endpoint: `GET /api/admin/history`.
- **Welcome animation:** a full-screen intro plays once right after a player joins (tap to skip). It does not replay on reload.
