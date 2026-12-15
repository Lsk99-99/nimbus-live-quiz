package org.nimbus.livequiz.service;

import java.util.*;
import org.nimbus.livequiz.domain.*;
import org.nimbus.livequiz.game.QuestionView;
import org.nimbus.livequiz.game.Ranking;
import org.nimbus.livequiz.repo.*;
import org.nimbus.livequiz.ws.Presence;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Builds full state snapshots for (re)connecting clients. Players never get the answer before completion. */
@Service
public class StateService {
    private final QuizSessionRepository sessions;
    private final QuizRepository quizzes;
    private final QuestionRepository questions;
    private final PlayerRepository players;
    private final PlayerAnswerRepository answers;
    private final LeaderboardService leaderboard;
    private final Presence presence;
    private final Clock clock;

    public StateService(QuizSessionRepository sessions, QuizRepository quizzes, QuestionRepository questions,
                        PlayerRepository players, PlayerAnswerRepository answers, LeaderboardService leaderboard,
                        Presence presence, Clock clock) {
        this.sessions = sessions; this.quizzes = quizzes; this.questions = questions; this.players = players;
        this.answers = answers; this.leaderboard = leaderboard; this.presence = presence; this.clock = clock;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> forPlayer(Player p) {
        QuizSession s = sessions.findById(p.getSessionId()).orElseThrow(() -> GameException.notFound("Session not found"));
        Quiz quiz = quizzes.findById(s.getQuizId()).orElseThrow();
        int total = (int) questions.countByQuizId(quiz.getId());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("title", quiz.getTitle());
        m.put("status", s.getStatus().name());
        m.put("timerSeconds", s.getTimerSeconds());
        m.put("total", total);
        m.put("playerCount", presence.count(s.getId()));
        m.put("serverNowMs", clock.now().toEpochMilli());
        m.put("you", Map.of("id", p.getId(), "name", p.getDisplayName()));

        String phase = switch (s.getStatus()) {
            case LOBBY -> "LOBBY";
            case FINISHED -> "FINISHED";
            default -> "QUESTION";
        };
        if (s.getStatus() == SessionStatus.QUESTION_ACTIVE || s.getStatus() == SessionStatus.QUESTION_COMPLETED) {
            Question q = questions.findByQuizIdAndPosition(quiz.getId(), s.getCurrentPosition()).orElseThrow();
            Optional<PlayerAnswer> mine = answers.findByPlayerIdAndQuestionId(p.getId(), q.getId());
            m.put("question", new QuestionView(q.getId(), s.getCurrentPosition(), total, q.getText(), q.getOptions()));
            m.put("startedAtMs", s.getQuestionStartedAt().toEpochMilli());
            m.put("deadlineMs", s.getQuestionDeadline().toEpochMilli());
            m.put("yourOption", mine.map(PlayerAnswer::getOptionIndex).orElse(null));
            if (s.getStatus() == SessionStatus.QUESTION_ACTIVE) {
                phase = mine.isPresent() ? "ANSWERED" : "QUESTION";
            } else {
                phase = "REVEAL";
                m.put("correctIndex", q.getCorrectIndex()); // safe: question is closed
                m.put("points", mine.map(PlayerAnswer::getPoints).orElse(0));
                m.put("correct", mine.map(a -> a.getOptionIndex() == q.getCorrectIndex()).orElse(false));
                m.put("isLast", s.getCurrentPosition() + 1 >= total);
            }
        }
        m.put("phase", phase);
        if (s.getStatus() != SessionStatus.LOBBY) {
            List<Ranking.Row> board = leaderboard.board(s);
            m.put("top", GameFacade.top(board, 10));
            board.stream().filter(r -> r.playerId() == p.getId()).findFirst().ifPresent(r ->
                    m.put("me", Map.of("rank", r.rank(), "score", r.score(), "totalPlayers", board.size())));
        }
        return m;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> forAdmin(long adminId, long sessionId) {
        QuizSession s = sessions.findById(sessionId).orElseThrow(() -> GameException.notFound("Session not found"));
        Quiz quiz = quizzes.findById(s.getQuizId()).orElseThrow(() -> GameException.notFound("Session not found"));
        if (quiz.getAdminId() != adminId) throw GameException.notFound("Session not found");
        int total = (int) questions.countByQuizId(quiz.getId());
        Set<Long> connected = presence.connectedIds(s.getId());
        List<Player> all = players.findBySessionIdOrderByIdAsc(s.getId());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.getId());
        m.put("joinCode", s.getJoinCode());
        m.put("title", quiz.getTitle());
        m.put("status", s.getStatus().name());
        m.put("timerSeconds", s.getTimerSeconds());
        m.put("total", total);
        m.put("position", s.getCurrentPosition());
        m.put("serverNowMs", clock.now().toEpochMilli());
        List<Map<String, Object>> pl = new ArrayList<>();
        for (Player p : all) pl.add(Map.of("id", p.getId(), "name", p.getDisplayName(), "connected", connected.contains(p.getId())));
        m.put("players", pl);
        m.put("connectedCount", connected.size());
        if (s.getStatus() == SessionStatus.QUESTION_ACTIVE || s.getStatus() == SessionStatus.QUESTION_COMPLETED) {
            Question q = questions.findByQuizIdAndPosition(quiz.getId(), s.getCurrentPosition()).orElseThrow();
            Map<String, Object> qm = new LinkedHashMap<>();
            qm.put("id", q.getId()); qm.put("text", q.getText()); qm.put("options", q.getOptions());
            qm.put("correctIndex", q.getCorrectIndex()); // admin only
            m.put("question", qm);
            m.put("answered", answers.countByQuestionId(q.getId()));
            m.put("startedAtMs", s.getQuestionStartedAt().toEpochMilli());
            m.put("deadlineMs", s.getQuestionDeadline().toEpochMilli());
            m.put("isLast", s.getCurrentPosition() + 1 >= total);
        }
        if (s.getStatus() != SessionStatus.LOBBY) m.put("top", GameFacade.top(leaderboard.board(s), 1000));
        return m;
    }

    /** Finished games for this admin (newest first) with their top three, for the winners history page. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> history(long adminId) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (QuizSession s : sessions.findFinishedByAdmin(adminId, SessionStatus.FINISHED, PageRequest.of(0, 30))) {
            String title = quizzes.findById(s.getQuizId()).map(Quiz::getTitle).orElse("");
            List<Ranking.Row> board = leaderboard.board(s);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", s.getId());
            m.put("title", title);
            m.put("joinCode", s.getJoinCode());
            m.put("at", s.getCreatedAt() == null ? 0L : s.getCreatedAt().toEpochMilli());
            m.put("playerCount", board.size());
            m.put("top", GameFacade.top(board, 3));
            out.add(m);
        }
        return out;
    }
}
