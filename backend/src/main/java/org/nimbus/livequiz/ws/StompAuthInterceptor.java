package org.nimbus.livequiz.ws;

import java.security.Principal;
import java.util.Map;
import java.util.Optional;
import org.nimbus.livequiz.domain.Player;
import org.nimbus.livequiz.domain.Quiz;
import org.nimbus.livequiz.domain.QuizSession;
import org.nimbus.livequiz.repo.PlayerRepository;
import org.nimbus.livequiz.repo.QuizRepository;
import org.nimbus.livequiz.repo.QuizSessionRepository;
import org.nimbus.livequiz.security.AdminPrincipal;
import org.nimbus.livequiz.security.JwtService;
import org.nimbus.livequiz.service.PlayerAuth;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

/**
 * Authenticates STOMP CONNECT (admin JWT or player token) and authorizes every SUBSCRIBE.
 * Clients may never SEND: all game input goes through REST.
 */
@Component
public class StompAuthInterceptor implements ChannelInterceptor {
    private final JwtService jwt;
    private final PlayerAuth playerAuth;
    private final QuizSessionRepository sessions;
    private final QuizRepository quizzes;

    public StompAuthInterceptor(JwtService jwt, PlayerAuth playerAuth, QuizSessionRepository sessions, QuizRepository quizzes) {
        this.jwt = jwt; this.playerAuth = playerAuth; this.sessions = sessions; this.quizzes = quizzes;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor acc = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (acc == null || acc.getCommand() == null) return message;
        StompCommand cmd = acc.getCommand();
        if (cmd == StompCommand.CONNECT) connect(acc);
        else if (cmd == StompCommand.SUBSCRIBE) subscribe(acc);
        else if (cmd == StompCommand.SEND) throw new MessagingException("Sending is not allowed");
        return message;
    }

    private void connect(StompHeaderAccessor acc) {
        Map<String, Object> attrs = acc.getSessionAttributes();
        if (attrs == null) throw new MessagingException("No session");
        String bearer = acc.getFirstNativeHeader("Authorization");
        if (bearer != null && bearer.startsWith("Bearer ")) {
            AdminPrincipal admin = jwt.verify(bearer.substring(7)).orElseThrow(() -> new MessagingException("Unauthorized"));
            attrs.put("role", "admin");
            attrs.put("adminId", admin.id());
            acc.setUser(named("a-" + admin.id()));
            return;
        }
        String token = acc.getFirstNativeHeader("X-Player-Token");
        Optional<Player> p = playerAuth.resolve(token);
        if (p.isEmpty()) throw new MessagingException("Unauthorized");
        QuizSession s = sessions.findById(p.get().getSessionId()).orElseThrow(() -> new MessagingException("Unauthorized"));
        attrs.put("role", "player");
        attrs.put("playerId", p.get().getId());
        attrs.put("sessionId", s.getId());
        attrs.put("code", s.getJoinCode());
        acc.setUser(named(Events.playerUser(p.get().getId())));
    }

    private void subscribe(StompHeaderAccessor acc) {
        Map<String, Object> attrs = acc.getSessionAttributes();
        String dest = acc.getDestination();
        if (attrs == null || dest == null || attrs.get("role") == null) throw new MessagingException("Unauthorized");
        if (dest.startsWith("/user/queue/")) return; // per-user queues are private by construction
        String role = (String) attrs.get("role");
        if ("player".equals(role)) {
            if (dest.equals("/topic/session/" + attrs.get("code"))) return;
            throw new MessagingException("Forbidden destination");
        }
        // admin: must own the session whose code is in the destination
        String prefix = "/topic/session/";
        if (!dest.startsWith(prefix)) throw new MessagingException("Forbidden destination");
        String code = dest.substring(prefix.length());
        if (code.endsWith("/admin")) code = code.substring(0, code.length() - "/admin".length());
        QuizSession s = sessions.findByJoinCode(code).orElseThrow(() -> new MessagingException("Forbidden destination"));
        Quiz q = quizzes.findById(s.getQuizId()).orElseThrow(() -> new MessagingException("Forbidden destination"));
        if (!Long.valueOf(q.getAdminId()).equals(attrs.get("adminId"))) throw new MessagingException("Forbidden destination");
    }

    private static Principal named(String name) { return () -> name; }
}
