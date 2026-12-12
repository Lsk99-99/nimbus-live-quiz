package org.nimbus.livequiz.domain;

import jakarta.persistence.*;
import java.util.List;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "question")
public class Question {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "quiz_id", nullable = false)
    private Long quizId;
    @Column(name = "external_id", nullable = false)
    private String externalId;
    @Column(nullable = false)
    private int position;
    @Column(nullable = false, columnDefinition = "text")
    private String text;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private List<String> options;
    @Column(name = "correct_index", nullable = false)
    private int correctIndex;

    protected Question() {}
    public Question(Long quizId, String externalId, int position, String text, List<String> options, int correctIndex) {
        this.quizId = quizId; this.externalId = externalId; this.position = position;
        this.text = text; this.options = options; this.correctIndex = correctIndex;
    }
    public Long getId() { return id; }
    public Long getQuizId() { return quizId; }
    public String getExternalId() { return externalId; }
    public int getPosition() { return position; }
    public String getText() { return text; }
    public List<String> getOptions() { return options; }
    public int getCorrectIndex() { return correctIndex; }
}
