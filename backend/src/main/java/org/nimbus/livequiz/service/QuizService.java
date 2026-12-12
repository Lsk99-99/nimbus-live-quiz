package org.nimbus.livequiz.service;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.nimbus.livequiz.bank.BankResult;
import org.nimbus.livequiz.bank.ParsedQuestion;
import org.nimbus.livequiz.bank.QuestionBankParser;
import org.nimbus.livequiz.domain.Question;
import org.nimbus.livequiz.domain.Quiz;
import org.nimbus.livequiz.domain.QuizSession;
import org.nimbus.livequiz.repo.QuestionRepository;
import org.nimbus.livequiz.repo.QuizRepository;
import org.nimbus.livequiz.repo.QuizSessionRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class QuizService {
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
    private static final SecureRandom RNG = new SecureRandom();

    private final QuizRepository quizzes;
    private final QuestionRepository questions;
    private final QuizSessionRepository sessions;
    private final ObjectProvider<S3Archive> archive;

    public QuizService(QuizRepository quizzes, QuestionRepository questions, QuizSessionRepository sessions,
                       ObjectProvider<S3Archive> archive) {
        this.quizzes = quizzes; this.questions = questions; this.sessions = sessions; this.archive = archive;
    }

    private Quiz owned(long quizId, long adminId) {
        return quizzes.findByIdAndAdminId(quizId, adminId).orElseThrow(() -> GameException.notFound("Quiz not found"));
    }

    private static void checkTimer(int t) {
        if (t != 60 && t != 120) throw GameException.bad("BAD_TIMER", "Timer must be 60 or 120 seconds");
    }

    public Map<String, Object> summary(Quiz q) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", q.getId()); m.put("title", q.getTitle()); m.put("timerSeconds", q.getTimerSeconds());
        m.put("questionCount", questions.countByQuizId(q.getId()));
        m.put("locked", sessions.existsByQuizId(q.getId()));
        return m;
    }

    public List<Map<String, Object>> list(long adminId) {
        return quizzes.findByAdminIdOrderByIdDesc(adminId).stream().map(this::summary).toList();
    }

    public Map<String, Object> create(long adminId, String title, int timerSeconds) {
        checkTimer(timerSeconds);
        return summary(quizzes.save(new Quiz(adminId, title.trim(), timerSeconds)));
    }

    @Transactional
    public void delete(long adminId, long quizId) { quizzes.delete(owned(quizId, adminId)); }

    public BankResult validate(String filename, byte[] bytes) { return QuestionBankParser.parse(filename, bytes); }

    @Transactional
    public BankResult uploadQuestions(long adminId, long quizId, String filename, byte[] bytes) {
        Quiz quiz = owned(quizId, adminId);
        if (sessions.existsByQuizId(quizId))
            throw GameException.conflict("QUIZ_LOCKED", "This quiz already has game sessions; create a new quiz to change questions");
        BankResult r = QuestionBankParser.parse(filename, bytes);
        if (!r.ok()) return r;
        questions.deleteByQuizId(quizId);
        List<Question> rows = new ArrayList<>();
        int pos = 0;
        for (ParsedQuestion p : r.questions())
            rows.add(new Question(quiz.getId(), p.externalId(), pos++, p.text(), p.options(), p.correctIndex()));
        questions.saveAll(rows);
        S3Archive a = archive.getIfAvailable();
        if (a != null) {
            try { a.store(adminId, quizId, filename, bytes); }
            catch (RuntimeException e) { /* archiving is best-effort; the upload itself succeeded */ }
        }
        return r;
    }

    /** Admin-only preview. Includes correct answers; never reachable by players. */
    public List<Map<String, Object>> preview(long adminId, long quizId) {
        owned(quizId, adminId);
        List<Map<String, Object>> out = new ArrayList<>();
        for (Question q : questions.findByQuizIdOrderByPosition(quizId)) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", q.getExternalId()); m.put("position", q.getPosition() + 1); m.put("text", q.getText());
            m.put("options", q.getOptions()); m.put("correctIndex", q.getCorrectIndex());
            out.add(m);
        }
        return out;
    }

    @Transactional
    public Map<String, Object> createSession(long adminId, long quizId, Integer timerOverride) {
        Quiz quiz = owned(quizId, adminId);
        if (questions.countByQuizId(quizId) == 0) throw GameException.conflict("NO_QUESTIONS", "Upload a question bank first");
        int timer = timerOverride == null ? quiz.getTimerSeconds() : timerOverride;
        checkTimer(timer);
        for (int attempt = 0; attempt < 10; attempt++) {
            try {
                QuizSession s = sessions.saveAndFlush(new QuizSession(quizId, newCode(), timer));
                return Map.of("id", s.getId(), "joinCode", s.getJoinCode(), "timerSeconds", s.getTimerSeconds());
            } catch (DataIntegrityViolationException e) { /* code collision, retry */ }
        }
        throw new IllegalStateException("Could not allocate a join code");
    }

    public List<Map<String, Object>> sessionsOf(long adminId, long quizId) {
        owned(quizId, adminId);
        return sessions.findByQuizIdOrderByIdDesc(quizId).stream()
                .map(s -> Map.<String, Object>of("id", s.getId(), "joinCode", s.getJoinCode(),
                        "status", s.getStatus().name(), "timerSeconds", s.getTimerSeconds())).toList();
    }

    private static String newCode() {
        StringBuilder b = new StringBuilder(6);
        for (int i = 0; i < 6; i++) b.append(ALPHABET.charAt(RNG.nextInt(ALPHABET.length())));
        return b.toString();
    }
}
