package org.nimbus.livequiz.service;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ScheduledFuture;
import java.util.stream.Collectors;
import org.nimbus.livequiz.domain.*;
import org.nimbus.livequiz.game.Ranking;
import org.nimbus.livequiz.repo.*;
import org.nimbus.livequiz.ws.Events;
import org.nimbus.livequiz.ws.Presence;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.stereotype.Service;

/** Orchestrates transactions (GameService) with timers and real-time publishing. Publishing happens after commit. */
@Service
public class GameFacade {
    private static final Logger log = LoggerFactory.getLogger(GameFacade.class);

    private final GameService game;
    private final LeaderboardService leaderboard;
    private final Events events;
    private final Presence presence;
    private final QuizSessionRepository sessions;
    private final QuestionRepository questions;
    private final PlayerRepository players;
    private final PlayerAnswerRepository answers;
    private final Clock clock;
    private final ThreadPoolTaskScheduler scheduler;
    private final Map<Long, ScheduledFuture<?>> timers = new ConcurrentHashMap<>();

    public GameFacade(GameService game, LeaderboardService leaderboard, Events events, Presence presence,
                      QuizSessionRepository sessions, QuestionRepository questions, PlayerRepository players,
                      PlayerAnswerRepository answers, Clock clock) {
        this.game = game; this.leaderboard = leaderboard; this.events = events; this.presence = presence;
        this.sessions = sessions; this.questions = questions; this.players = players; this.answers = answers; this.clock = clock;
        this.scheduler = new ThreadPoolTaskScheduler();
        this.scheduler.setPoolSize(2);
        this.scheduler.setThreadNamePrefix("game-timer-");
        this.scheduler.initialize();
    }

    // ---------- admin actions ----------

    public void start(long adminId, long sessionId) { afterAdvance(game.start(adminId, sessionId)); }

    public void next(long adminId, long sessionId) {
        GameService.Advance a = game.next(adminId, sessionId);
        if (a.kind() == GameService.Kind.FINISHED) publishFinished(a.sessionId(), a.code()); else afterAdvance(a);
    }

    public void finish(long adminId, long sessionId) {
        game.finish(adminId, sessionId).ifPresent(f -> {
            cancelTimer(f.sessionId());
            publishFinished(f.sessionId(), f.code());
        });
    }

    private void afterAdvance(GameService.Advance a) {
        long now = clock.now().toEpochMilli();
        if (a.kind() == GameService.Kind.STARTED)
            events.toAll(a.code(), Events.of("GAME_STARTED", "total", a.total(), "timerSeconds", a.timerSeconds()));
        else
            events.toAll(a.code(), Events.of("NEXT_QUESTION", "position", a.question().position()));
        events.toAll(a.code(), Events.of("QUESTION_STARTED",
                "question", a.question(), "startedAtMs", a.startedAtMs(), "deadlineMs", a.deadlineMs(),
                "serverNowMs", now, "timerSeconds", a.timerSeconds()));
        scheduleTimer(a.sessionId(), a.question().position(), Instant.ofEpochMilli(a.deadlineMs()));
    }

    // ---------- player actions ----------

    public void submit(long playerId, long questionId, int option) {
        GameService.Submitted s = game.submit(playerId, questionId, option);
        Set<Long> connected = presence.connectedIds(s.sessionId());
        events.toAdmin(s.code(), Events.of("ANSWER_SUBMITTED", "answered", s.answeredCount(),
                "connected", connected.size(), "totalPlayers", s.totalPlayers()));
        checkAllAnswered(s.sessionId());
    }

    // ---------- completion ----------

    /** Complete early once every connected player has answered. Disconnected players never block the game. */
    public void checkAllAnswered(long sessionId) {
        QuizSession s = sessions.findById(sessionId).orElse(null);
        if (s == null || s.getStatus() != SessionStatus.QUESTION_ACTIVE) return;
        Optional<Question> q = questions.findByQuizIdAndPosition(s.getQuizId(), s.getCurrentPosition());
        if (q.isEmpty()) return;
        Set<Long> connected = new HashSet<>(presence.connectedIds(sessionId));
        if (connected.isEmpty()) return; // be safe: with nobody connected, wait for the timer
        connected.removeAll(new HashSet<>(answers.findPlayerIdsByQuestionId(q.get().getId())));
        if (connected.isEmpty()) completeQuestion(sessionId, s.getCurrentPosition());
    }

    public void completeQuestion(long sessionId, int position) {
        try {
            game.complete(sessionId, position).ifPresent(c -> {
                cancelTimer(c.sessionId());
                publishCompleted(c);
            });
        } catch (Exception e) {
            log.error("Failed to complete question session={} position={}", sessionId, position, e);
        }
    }

    private void publishCompleted(GameService.Completed c) {
        QuizSession s = sessions.findById(c.sessionId()).orElseThrow();
        List<Ranking.Row> board = leaderboard.board(s);
        boolean last = c.position() + 1 >= c.total();
        events.toAll(c.code(), Events.of("QUESTION_COMPLETED", "questionId", c.questionId(), "position", c.position(),
                "correctIndex", c.correctIndex(), "counts", c.counts(), "isLast", last));
        events.toAll(c.code(), Events.of("LEADERBOARD_UPDATED", "top", top(board, 10)));
        events.toAdmin(c.code(), Events.of("LEADERBOARD_UPDATED", "top", top(board, board.size())));

        Map<Long, PlayerAnswer> byPlayer = answers.findByQuestionId(c.questionId()).stream()
                .collect(Collectors.toMap(PlayerAnswer::getPlayerId, a -> a, (a, b) -> a));
        for (Ranking.Row r : board) {
            PlayerAnswer a = byPlayer.get(r.playerId());
            events.toPlayer(r.playerId(), Events.of("PLAYER_RESULT", "questionId", c.questionId(),
                    "yourOption", a == null ? null : a.getOptionIndex(),
                    "correct", a != null && a.getOptionIndex() == c.correctIndex(),
                    "points", a == null ? 0 : a.getPoints(),
                    "totalScore", r.score(), "rank", r.rank(), "totalPlayers", board.size()));
        }
    }

    private void publishFinished(long sessionId, String code) {
        QuizSession s = sessions.findById(sessionId).orElseThrow();
        List<Ranking.Row> board = leaderboard.board(s);
        events.toAll(code, Events.of("GAME_FINISHED", "top", top(board, 10)));
        events.toAdmin(code, Events.of("GAME_FINISHED", "top", top(board, board.size())));
        for (Ranking.Row r : board)
            events.toPlayer(r.playerId(), Events.of("PLAYER_FINAL", "rank", r.rank(), "totalScore", r.score(), "totalPlayers", board.size()));
    }

    public static List<Map<String, Object>> top(List<Ranking.Row> rows, int n) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Ranking.Row r : rows.subList(0, Math.min(n, rows.size()))) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("rank", r.rank()); m.put("playerId", r.playerId()); m.put("name", r.name());
            m.put("score", r.score()); m.put("totalTimeMs", r.totalTimeMs());
            out.add(m);
        }
        return out;
    }

    // ---------- timers ----------

    private void scheduleTimer(long sessionId, int position, Instant deadline) {
        cancelTimer(sessionId);
        timers.put(sessionId, scheduler.schedule(() -> completeQuestion(sessionId, position), deadline));
    }

    private void cancelTimer(long sessionId) {
        ScheduledFuture<?> f = timers.remove(sessionId);
        if (f != null) f.cancel(false);
    }

    /** After a restart, resume any question that was in flight. */
    @EventListener(ApplicationReadyEvent.class)
    public void recover() {
        for (QuizSession s : sessions.findByStatus(SessionStatus.QUESTION_ACTIVE)) {
            if (s.getQuestionDeadline() == null) continue;
            log.info("Recovering active session {} at question {}", s.getId(), s.getCurrentPosition());
            if (!s.getQuestionDeadline().isAfter(clock.now())) completeQuestion(s.getId(), s.getCurrentPosition());
            else scheduleTimer(s.getId(), s.getCurrentPosition(), s.getQuestionDeadline());
        }
    }

    // ---------- presence ----------

    public void playerConnected(long sessionId, String code, long playerId, boolean first) {
        if (!first) return;
        String name = players.findById(playerId).map(Player::getDisplayName).orElse("");
        events.toAll(code, Events.of("PLAYER_JOINED", "name", name, "playerCount", presence.count(sessionId)));
    }

    public void playerDisconnected(long sessionId, long playerId, boolean wasLast) {
        if (!wasLast) return;
        sessions.findById(sessionId).ifPresent(s -> {
            String name = players.findById(playerId).map(Player::getDisplayName).orElse("");
            events.toAll(s.getJoinCode(), Events.of("PLAYER_DISCONNECTED", "name", name, "playerCount", presence.count(sessionId)));
            checkAllAnswered(sessionId);
        });
    }

    /** Resync a (re)subscribing player's countdown without periodic ticking. */
    public void sendTimer(long playerId, QuizSession s) {
        if (s.getStatus() != SessionStatus.QUESTION_ACTIVE) return;
        events.toPlayer(playerId, Events.of("TIMER_UPDATED", "deadlineMs", s.getQuestionDeadline().toEpochMilli(),
                "serverNowMs", clock.now().toEpochMilli()));
    }

}
