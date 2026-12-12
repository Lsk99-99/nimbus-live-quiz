package org.nimbus.livequiz.service;

import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import org.nimbus.livequiz.domain.Player;
import org.nimbus.livequiz.domain.QuizSession;
import org.nimbus.livequiz.domain.SessionStatus;
import org.nimbus.livequiz.repo.PlayerRepository;
import org.nimbus.livequiz.repo.QuizRepository;
import org.nimbus.livequiz.repo.QuizSessionRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;

@Service
public class JoinService {
    private static final Pattern NAME = Pattern.compile("^[\\p{L}\\p{N}][\\p{L}\\p{N} _.-]{0,19}$");
    private final QuizSessionRepository sessions;
    private final QuizRepository quizzes;
    private final PlayerRepository players;

    public JoinService(QuizSessionRepository sessions, QuizRepository quizzes, PlayerRepository players) {
        this.sessions = sessions; this.quizzes = quizzes; this.players = players;
    }

    public static String normalizeCode(String code) { return code == null ? "" : code.trim().toUpperCase(Locale.ROOT); }

    public static String normalizeName(String name) {
        String n = name == null ? "" : name.trim().replaceAll("\\s+", " ");
        if (n.length() < 2 || !NAME.matcher(n).matches())
            throw GameException.bad("BAD_NAME", "Use 2-20 letters, numbers, spaces, _ . or -");
        return n;
    }

    public Map<String, Object> info(String code) {
        QuizSession s = sessions.findByJoinCode(normalizeCode(code)).orElseThrow(() -> GameException.notFound("Game not found"));
        String title = quizzes.findById(s.getQuizId()).map(q -> q.getTitle()).orElse("");
        return Map.of("title", title, "status", s.getStatus().name(), "joinable", s.getStatus() == SessionStatus.LOBBY);
    }

    public Map<String, Object> join(String code, String rawName) {
        String name = normalizeName(rawName);
        QuizSession s = sessions.findByJoinCode(normalizeCode(code)).orElseThrow(() -> GameException.notFound("Game not found"));
        if (s.getStatus() != SessionStatus.LOBBY)
            throw GameException.conflict("NOT_JOINABLE", "This game has already started or ended");
        if (players.existsBySessionIdAndDisplayNameIgnoreCase(s.getId(), name))
            throw GameException.conflict("NAME_TAKEN", "That name is taken, pick another");
        String token = PlayerAuth.newToken();
        try {
            Player p = players.saveAndFlush(new Player(s.getId(), name, PlayerAuth.hash(token)));
            return Map.of("token", token, "playerId", p.getId(), "name", p.getDisplayName());
        } catch (DataIntegrityViolationException e) {
            throw GameException.conflict("NAME_TAKEN", "That name is taken, pick another");
        }
    }
}
