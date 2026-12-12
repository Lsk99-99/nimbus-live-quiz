package org.nimbus.livequiz.security;

import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Per-IP limits. Login is tight (brute force). Join is generous because a whole venue
 * often shares one NAT IP; the real guard on join is the per-session unique-name rule.
 */
@Component
public class RateLimitFilter extends OncePerRequestFilter {
    private final ConcurrentHashMap<String, Bucket> login = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Bucket> join = new ConcurrentHashMap<>();

    private static Bucket bucket(int perMinute) {
        return Bucket.builder().addLimit(Bandwidth.builder().capacity(perMinute)
                .refillIntervally(perMinute, Duration.ofMinutes(1)).build()).build();
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String path = req.getRequestURI();
        Bucket b = null;
        if (path.equals("/api/admin/login")) b = login.computeIfAbsent(req.getRemoteAddr(), k -> bucket(10));
        else if (path.equals("/api/join")) b = join.computeIfAbsent(req.getRemoteAddr(), k -> bucket(600));
        if (b != null && !b.tryConsume(1)) {
            res.setStatus(429);
            res.setContentType("application/json");
            res.getWriter().write("{\"error\":\"RATE_LIMITED\",\"message\":\"Too many requests, slow down\"}");
            return;
        }
        chain.doFilter(req, res);
    }
}
