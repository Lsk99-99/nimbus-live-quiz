package org.nimbus.livequiz.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "player_answer")
public class PlayerAnswer {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "player_id", nullable = false)
    private Long playerId;
    @Column(name = "question_id", nullable = false)
    private Long questionId;
    @Column(name = "option_index", nullable = false)
    private int optionIndex;
    @Column(name = "response_ms", nullable = false)
    private long responseMs;
    @Column(nullable = false)
    private int points;

    protected PlayerAnswer() {}
    public PlayerAnswer(Long playerId, Long questionId, int optionIndex, long responseMs, int points) {
        this.playerId = playerId; this.questionId = questionId; this.optionIndex = optionIndex;
        this.responseMs = responseMs; this.points = points;
    }
    public Long getId() { return id; }
    public Long getPlayerId() { return playerId; }
    public Long getQuestionId() { return questionId; }
    public int getOptionIndex() { return optionIndex; }
    public long getResponseMs() { return responseMs; }
    public int getPoints() { return points; }
}
