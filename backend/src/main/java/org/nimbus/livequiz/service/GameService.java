package org.nimbus.livequiz.service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.nimbus.livequiz.domain.*;
import org.nimbus.livequiz.game.QuestionView;
import org.nimbus.livequiz.game.Scoring;
import org.nimbus.livequiz.repo.*;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * All game state transitions. Every mutating method takes a row lock on the session first, so
 * start/next/finish/submit/complete for one session are strictly serialized and idempotent.
 */
@Service
public class GameService {
    public enum Kind { STARTED, NEXT, FINISHED }

    public record Advance(Kind kind, long sessionId, String code, int timerSeconds, int total,
                          QuestionView question, long startedAtMs, long deadlineMs) {}
    public record Completed(long sessionId, String code, long questionId, int position, int total, int correctIndex, int[] counts) {}
    public record Submitted(long sessionId, String code, int answeredCount, long totalPlayers) {}
    public record Finished(long sessionId, String code) {}

    private final QuizSessionRepository sessions;
    private final QuizRepository quizzes;
    private final QuestionRepository questions;
    private final PlayerRepository players;
    private final PlayerAnswerRepository answers;
    private final LeaderboardService leaderboard;
    private final Clock clock;

    public GameService(QuizSessionRepository sessions, QuizRepository quizzes, QuestionRepository questions,
                       PlayerRepository players, PlayerAnswerRepository answers, LeaderboardService leaderboard, Clock clock) {
        this.sessions = sessions; this.quizzes = quizzes; this.questions = questions;
        this.players = players; this.answers = answers; this.leaderboard = leaderboard; this.clock = clock;
    }

    private QuizSession lockOwned(long sessionId, long adminId) {
        QuizSession s = sessions.lockById(sessionId).orElseThrow(() -> GameException.notFound("Session not found"));
        Quiz q = quizzes.findById(s.getQuizId()).orElseThrow(() -> GameException.notFound("Session not found"));
        if (q.getAdminId() != adminId) throw GameException.notFound("Session not found");
        return s;
    }

    /** Cinematic "Get ready" intro: the first question's clock starts this long after the host clicks Start. */
    public static final long INTRO_MS = 5000;

    @Transactional
    public Advance start(long adminId, long sessionId) {
        QuizSession s = lockOwned(sessionId, adminId);
        if (s.getStatus() != SessionStatus.LOBBY) throw GameException.conflict("BAD_STATE", "Game already started");
        if (players.countBySessionId(sessionId) == 0) throw GameException.conflict("NO_PLAYERS", "No players have joined yet");
        long total = questions.countByQuizId(s.getQuizId());
        if (total == 0) throw GameException.conflict("NO_QUESTIONS", "Quiz has no questions");
        return begin(s, 0, (int) total, Kind.STARTED, INTRO_MS);
    }

    @Transactional
    public Advance next(long adminId, long sessionId) {
        QuizSession s = lockOwned(sessionId, adminId);
        if (s.getStatus() != SessionStatus.QUESTION_COMPLETED)
            throw GameException.conflict("BAD_STATE", "Current question is not finished yet");
        long total = questions.countByQuizId(s.getQuizId());
        int nextPos = s.getCurrentPosition() + 1;
        if (nextPos >= total) {
            s.setStatus(SessionStatus.FINISHED);
            sessions.save(s);
            return new Advance(Kind.FINISHED, s.getId(), s.getJoinCode(), s.getTimerSeconds(), (int) total, null, 0, 0);
        }
        return begin(s, nextPos, (int) total, Kind.NEXT, 0);
    }

    private Advance begin(QuizSession s, int position, int total, Kind kind, long delayMs) {
        Question q = questions.findByQuizIdAndPosition(s.getQuizId(), position)
                .orElseThrow(() -> GameException.conflict("NO_QUESTIONS", "Question missing"));
        Instant start = clock.now().plusMillis(delayMs);
        Instant deadline = start.plusSeconds(s.getTimerSeconds());
        s.setStatus(SessionStatus.QUESTION_ACTIVE);
        s.setCurrentPosition(position);
        s.setQuestionStartedAt(start);
        s.setQuestionDeadline(deadline);
        sessions.save(s);
        return new Advance(kind, s.getId(), s.getJoinCode(), s.getTimerSeconds(), total,
                new QuestionView(q.getId(), position, total, q.getText(), q.getOptions()),
                start.toEpochMilli(), deadline.toEpochMilli());
    }

    /** Ends the game from any state. Returns empty if it was already finished. */
    @Transactional
    public Optional<Finished> finish(long adminId, long sessionId) {
        QuizSession s = lockOwned(sessionId, adminId);
        if (s.getStatus() == SessionStatus.FINISHED) return Optional.empty();
        s.setStatus(SessionStatus.FINISHED);
        sessions.save(s);
        leaderboard.evict(s.getId());
        return Optional.of(new Finished(s.getId(), s.getJoinCode()));
    }

    /** Idempotent: only the first caller (timer or "everyone answered") gets a result. */
    @Transactional
    public Optional<Completed> complete(long sessionId, int position) {
        QuizSession s = sessions.lockById(sessionId).orElse(null);
        if (s == null || s.getStatus() != SessionStatus.QUESTION_ACTIVE || s.getCurrentPosition() != position)
            return Optional.empty();
        Question q = questions.findByQuizIdAndPosition(s.getQuizId(), position).orElseThrow();
        s.setStatus(SessionStatus.QUESTION_COMPLETED);
        sessions.save(s);
        int[] counts = new int[4];
        for (Object[] row : answers.optionCounts(q.getId())) counts[((Number) row[0]).intValue()] = ((Number) row[1]).intValue();
        long total = questions.countByQuizId(s.getQuizId());
        return Optional.of(new Completed(s.getId(), s.getJoinCode(), q.getId(), position, (int) total, q.getCorrectIndex(), counts));
    }

    @Transactional
    public Submitted submit(long playerId, long questionId, int optionIndex) {
        Player p = players.findById(playerId).orElseThrow(() -> GameException.notFound("Player not found"));
        QuizSession s = sessions.lockById(p.getSessionId()).orElseThrow(() -> GameException.notFound("Session not found"));
        if (s.getStatus() != SessionStatus.QUESTION_ACTIVE)
            throw GameException.conflict("QUESTION_CLOSED", "No question is open for answers");
        Question q = questions.findByQuizIdAndPosition(s.getQuizId(), s.getCurrentPosition()).orElseThrow();
        if (q.getId() != questionId) throw GameException.conflict("WRONG_QUESTION", "That question is no longer active");
        if (optionIndex < 0 || optionIndex > 3) throw GameException.bad("BAD_OPTION", "Invalid option");
        Instant now = clock.now();
        if (now.isBefore(s.getQuestionStartedAt())) throw GameException.conflict("NOT_STARTED", "Get ready - the question has not started yet");
        if (now.isAfter(s.getQuestionDeadline())) throw GameException.conflict("QUESTION_CLOSED", "Time is up");
        if (answers.existsByPlayerIdAndQuestionId(playerId, questionId))
            throw GameException.conflict("ALREADY_ANSWERED", "You already answered this question");
        long responseMs = Math.max(0, Duration.between(s.getQuestionStartedAt(), now).toMillis());
        int points = Scoring.points(s.getTimerSeconds(), responseMs, optionIndex == q.getCorrectIndex());
        try {
            answers.saveAndFlush(new PlayerAnswer(playerId, questionId, optionIndex, responseMs, points));
        } catch (DataIntegrityViolationException e) {
            throw GameException.conflict("ALREADY_ANSWERED", "You already answered this question");
        }
        return new Submitted(s.getId(), s.getJoinCode(),
                (int) answers.countByQuestionId(questionId), players.countBySessionId(s.getId()));
    }
}
