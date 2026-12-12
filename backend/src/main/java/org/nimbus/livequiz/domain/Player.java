package org.nimbus.livequiz.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "player")
public class Player {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(name = "session_id", nullable = false)
    private Long sessionId;
    @Column(name = "display_name", nullable = false)
    private String displayName;
    @Column(name = "token_hash", nullable = false, unique = true)
    private String tokenHash;

    protected Player() {}
    public Player(Long sessionId, String displayName, String tokenHash) {
        this.sessionId = sessionId; this.displayName = displayName; this.tokenHash = tokenHash;
    }
    public Long getId() { return id; }
    public Long getSessionId() { return sessionId; }
    public String getDisplayName() { return displayName; }
    public String getTokenHash() { return tokenHash; }
}
