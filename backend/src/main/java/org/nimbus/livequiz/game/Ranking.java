package org.nimbus.livequiz.game;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Leaderboard ordering: highest total score first; ties broken by lower total answer time.
 * An unanswered (completed) question counts as the full time limit so skipping cannot help a tie-break.
 * Players equal on both score and time share a rank (1,1,3).
 */
public final class Ranking {
    private Ranking() {}

    public record Input(long playerId, String name, int score, long answeredMs, int answeredCount) {}

    public record Row(int rank, long playerId, String name, int score, long totalTimeMs) {}

    public static List<Row> rank(List<Input> inputs, int completedQuestions, int timerSeconds) {
        long timerMs = timerSeconds * 1000L;
        record Tmp(Input in, long totalMs) {}
        List<Tmp> tmp = new ArrayList<>();
        for (Input in : inputs) {
            int missed = Math.max(0, completedQuestions - in.answeredCount());
            tmp.add(new Tmp(in, in.answeredMs() + missed * timerMs));
        }
        tmp.sort(Comparator.<Tmp>comparingInt(t -> -t.in().score())
                .thenComparingLong(Tmp::totalMs)
                .thenComparingLong(t -> t.in().playerId()));
        List<Row> rows = new ArrayList<>();
        for (int i = 0; i < tmp.size(); i++) {
            Tmp t = tmp.get(i);
            int rank = i + 1;
            if (i > 0) {
                Row prev = rows.get(i - 1);
                if (prev.score() == t.in().score() && prev.totalTimeMs() == t.totalMs()) rank = prev.rank();
            }
            rows.add(new Row(rank, t.in().playerId(), t.in().name(), t.in().score(), t.totalMs()));
        }
        return rows;
    }
}
