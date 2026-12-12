package org.nimbus.livequiz.ws;

import java.security.Principal;
import java.util.Optional;
import org.nimbus.livequiz.domain.Player;
import org.nimbus.livequiz.domain.QuizSession;
import org.nimbus.livequiz.repo.PlayerRepository;
import org.nimbus.livequiz.repo.QuizSessionRepository;
import org.nimbus.livequiz.service.GameFacade;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;
import org.springframework.web.socket.messaging.SessionSubscribeEvent;

@Component
public class PresenceListener {
    private final Presence presence;
    private final GameFacade facade;
    private final QuizSessionRepository sessions;
    private final PlayerRepository players;

    public PresenceListener(Presence presence, GameFacade facade, QuizSessionRepository sessions, PlayerRepository players) {
        this.presence = presence; this.facade = facade; this.sessions = sessions; this.players = players;
    }

    /** Player principals are named "p-{playerId}" by the auth interceptor; admins are "a-{id}" and ignored here. */
    private Optional<Player> playerOf(Principal user) {
        if (user == null || !user.getName().startsWith("p-")) return Optional.empty();
        try { return players.findById(Long.parseLong(user.getName().substring(2))); }
        catch (NumberFormatException ex) { return Optional.empty(); }
    }

    @EventListener
    public void onConnected(SessionConnectedEvent e) {
        String wsId = StompHeaderAccessor.wrap(e.getMessage()).getSessionId();
        playerOf(e.getUser()).ifPresent(p -> sessions.findById(p.getSessionId()).ifPresent(s -> {
            boolean first = presence.connect(s.getId(), p.getId(), wsId);
            facade.playerConnected(s.getId(), s.getJoinCode(), p.getId(), first);
        }));
    }

    @EventListener
    public void onSubscribe(SessionSubscribeEvent e) {
        playerOf(e.getUser()).ifPresent(p -> {
            QuizSession s = sessions.findById(p.getSessionId()).orElse(null);
            if (s != null) facade.sendTimer(p.getId(), s);
        });
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent e) {
        presence.disconnect(e.getSessionId()).ifPresent(l -> facade.playerDisconnected(l.sessionId(), l.playerId(), l.wasLast()));
    }
}
