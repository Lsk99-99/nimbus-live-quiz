package org.nimbus.livequiz.service;

import java.time.Instant;
import org.springframework.stereotype.Component;

/** Single source of time so tests can control it. */
@Component
public class Clock {
    public Instant now() { return Instant.now(); }
}
