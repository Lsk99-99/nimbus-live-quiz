package org.nimbus.livequiz.game;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;

class ScoringTest {
    @Test void officialExamples60s() {
        assertEquals(554, Scoring.points(60, 6_000, true));
        assertEquals(540, Scoring.points(60, 20_000, true));
        assertEquals(506, Scoring.points(60, 54_000, true));
    }
    @Test void maxBonus120s() { assertEquals(620, Scoring.points(120, 0, true)); }
    @Test void wrongIsZero() { assertEquals(0, Scoring.points(60, 1_000, false)); }
    @Test void atDeadlineIsBaseOnly() { assertEquals(500, Scoring.points(60, 60_000, true)); }
    @Test void partialSecondsFloor() { assertEquals(553, Scoring.points(60, 6_001, true)); }

    @Test void rankingScoreThenTime() {
        var rows = Ranking.rank(List.of(
                new Ranking.Input(1, "a", 1000, 20_000, 2),
                new Ranking.Input(2, "b", 1000, 10_000, 2),
                new Ranking.Input(3, "c", 1100, 50_000, 2)), 2, 60);
        assertEquals(List.of(3L, 2L, 1L), rows.stream().map(Ranking.Row::playerId).toList());
        assertEquals(List.of(1, 2, 3), rows.stream().map(Ranking.Row::rank).toList());
    }
    @Test void unansweredCountsAsFullTimer() {
        var rows = Ranking.rank(List.of(
                new Ranking.Input(1, "skipper", 0, 0, 0),
                new Ranking.Input(2, "answerer", 0, 30_000, 1)), 1, 60);
        assertEquals(2L, rows.get(0).playerId());
    }
    @Test void exactTiesShareRank() {
        var rows = Ranking.rank(List.of(
                new Ranking.Input(1, "a", 500, 5_000, 1),
                new Ranking.Input(2, "b", 500, 5_000, 1),
                new Ranking.Input(3, "c", 100, 5_000, 1)), 1, 60);
        assertEquals(List.of(1, 1, 3), rows.stream().map(Ranking.Row::rank).toList());
    }
}
