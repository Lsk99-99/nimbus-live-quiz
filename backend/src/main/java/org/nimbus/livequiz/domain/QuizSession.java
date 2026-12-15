package org.nimbus.livequiz.domain;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "quiz_session")
public class QuizSession {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "quiz_id", nullable = false)
    private Long quizId;
    @Column(name = "join_code", nullable = false, unique = true)
    private String joinCode;
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private SessionStatus status = SessionStatus.LOBBY;
    @Column(name = "current_position", nullable = false)
    private int currentPosition = -1;
    @Column(name = "question_started_at")
    private Instant questionStartedAt;
    @Column(name = "question_deadline")
    private Instant questionDeadline;
    @Column(name = "timer_seconds", nullable = false)
    private int timerSeconds = 60;
    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;

    protected QuizSession() {}
    public QuizSession(Long quizId, String joinCode, int timerSeconds) {
        if (timerSeconds != 60 && timerSeconds != 120) throw new IllegalArgumentException("timer must be 60 or 120");
        this.quizId = quizId; this.joinCode = joinCode; this.timerSeconds = timerSeconds;
    }
    public int getTimerSeconds() { return timerSeconds; }
    public Instant getCreatedAt() { return createdAt; }
    public Long getId() { return id; }
    public Long getQuizId() { return quizId; }
    public String getJoinCode() { return joinCode; }
    public SessionStatus getStatus() { return status; }
    public int getCurrentPosition() { return currentPosition; }
    public Instant getQuestionStartedAt() { return questionStartedAt; }
    public Instant getQuestionDeadline() { return questionDeadline; }
    public void setStatus(SessionStatus s) { this.status = s; }
    public void setCurrentPosition(int p) { this.currentPosition = p; }
    public void setQuestionStartedAt(Instant t) { this.questionStartedAt = t; }
    public void setQuestionDeadline(Instant t) { this.questionDeadline = t; }
}
