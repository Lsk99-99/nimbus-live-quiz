package org.nimbus.livequiz.game;

/** Official scoring: correct = 500 + remaining whole seconds; wrong/unanswered = 0. */
public final class Scoring {
    public static final int BASE_POINTS = 500;
    private Scoring() {}

    public static int remainingSeconds(int timerSeconds, long responseMs) {
        long remainingMs = timerSeconds * 1000L - responseMs;
        if (remainingMs <= 0) return 0;
        return (int) (remainingMs / 1000);
    }

    public static int points(int timerSeconds, long responseMs, boolean correct) {
        if (!correct) return 0;
        return BASE_POINTS + remainingSeconds(timerSeconds, responseMs);
    }
}
