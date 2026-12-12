package org.nimbus.livequiz.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "quiz")
public class Quiz {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "admin_id", nullable = false)
    private Long adminId;
    @Column(nullable = false)
    private String title;
    @Column(name = "timer_seconds", nullable = false)
    private int timerSeconds;

    protected Quiz() {}
    public Quiz(Long adminId, String title, int timerSeconds) {
        if (timerSeconds != 60 && timerSeconds != 120) throw new IllegalArgumentException("timer must be 60 or 120");
        this.adminId = adminId; this.title = title; this.timerSeconds = timerSeconds;
    }
    public Long getId() { return id; }
    public Long getAdminId() { return adminId; }
    public String getTitle() { return title; }
    public int getTimerSeconds() { return timerSeconds; }
}
