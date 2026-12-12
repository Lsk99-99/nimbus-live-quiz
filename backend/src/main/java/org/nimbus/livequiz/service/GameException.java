package org.nimbus.livequiz.service;

import org.springframework.http.HttpStatus;

public class GameException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    public GameException(HttpStatus status, String code, String message) {
        super(message); this.status = status; this.code = code;
    }
    public HttpStatus status() { return status; }
    public String code() { return code; }
    public static GameException notFound(String m) { return new GameException(HttpStatus.NOT_FOUND, "NOT_FOUND", m); }
    public static GameException conflict(String code, String m) { return new GameException(HttpStatus.CONFLICT, code, m); }
    public static GameException bad(String code, String m) { return new GameException(HttpStatus.BAD_REQUEST, code, m); }
}
