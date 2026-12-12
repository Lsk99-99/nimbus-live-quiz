package org.nimbus.livequiz.ws;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Component;

/** Tracks which players have a live WebSocket. A player may have several tabs; counted once. */
@Component
public class Presence {
    public record Left(long sessionId, long playerId, boolean wasLast) {}
    private record Key(long sessionId, long playerId) {}

    private final Map<Key, Set<String>> conns = new HashMap<>();
    private final Map<String, Key> byWs = new HashMap<>();

    /** @return true if this is the player's first live connection. */
    public synchronized boolean connect(long sessionId, long playerId, String wsId) {
        Key k = new Key(sessionId, playerId);
        Set<String> set = conns.computeIfAbsent(k, x -> new HashSet<>());
        boolean first = set.isEmpty();
        set.add(wsId);
        byWs.put(wsId, k);
        return first;
    }

    public synchronized Optional<Left> disconnect(String wsId) {
        Key k = byWs.remove(wsId);
        if (k == null) return Optional.empty();
        Set<String> set = conns.get(k);
        set.remove(wsId);
        boolean last = set.isEmpty();
        if (last) conns.remove(k);
        return Optional.of(new Left(k.sessionId(), k.playerId(), last));
    }

    public synchronized Set<Long> connectedIds(long sessionId) {
        Set<Long> ids = new HashSet<>();
        for (Key k : conns.keySet()) if (k.sessionId() == sessionId) ids.add(k.playerId());
        return ids;
    }

    public synchronized int count(long sessionId) { return connectedIds(sessionId).size(); }
}
