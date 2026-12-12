package org.nimbus.livequiz.service;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import org.nimbus.livequiz.domain.QuizSession;
import org.nimbus.livequiz.domain.SessionStatus;
import org.nimbus.livequiz.game.Ranking;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

/** Computes the leaderboard from player_answer (single source of truth) and caches it per completed question. */
@Service
public class LeaderboardService {
    private record Cached(int completedPos, List<Ranking.Row> rows) {}

    private final JdbcTemplate jdbc;
    private final ConcurrentHashMap<Long, Cached> cache = new ConcurrentHashMap<>();

    public LeaderboardService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    /** Index of the last question whose results count. An active question never counts (prevents leaks). */
    public static int completedPosition(QuizSession s) {
        return switch (s.getStatus()) {
            case LOBBY -> -1;
            case QUESTION_ACTIVE -> s.getCurrentPosition() - 1;
            case QUESTION_COMPLETED, FINISHED -> s.getCurrentPosition();
        };
    }

    public List<Ranking.Row> board(QuizSession s) {
        int completedPos = completedPosition(s);
        if (s.getStatus() != SessionStatus.LOBBY) {
            Cached c = cache.get(s.getId());
            if (c != null && c.completedPos() == completedPos) return c.rows();
        }
        List<Ranking.Input> inputs = new ArrayList<>(jdbc.query("""
                select p.id, p.display_name,
                       coalesce(sum(a.points), 0) as score,
                       coalesce(sum(a.response_ms), 0) as ms,
                       count(a.id) as answered
                from player p
                left join player_answer a on a.player_id = p.id
                     and a.question_id in (select q.id from question q where q.quiz_id = ? and q.position <= ?)
                where p.session_id = ?
                group by p.id, p.display_name
                """,
                (rs, i) -> new Ranking.Input(rs.getLong(1), rs.getString(2), rs.getInt(3), rs.getLong(4), rs.getInt(5)),
                s.getQuizId(), completedPos, s.getId()));
        List<Ranking.Row> rows = Ranking.rank(inputs, completedPos + 1, s.getTimerSeconds());
        if (s.getStatus() != SessionStatus.LOBBY) cache.put(s.getId(), new Cached(completedPos, rows));
        return rows;
    }

    public void evict(long sessionId) { cache.remove(sessionId); }
}
