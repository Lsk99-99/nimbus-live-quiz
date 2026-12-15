package org.nimbus.livequiz.flow;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.nimbus.livequiz.service.Clock;
import org.nimbus.livequiz.service.GameFacade;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.*;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.testcontainers.containers.PostgreSQLContainer;

/**
 * End-to-end REST flow against real PostgreSQL (requires Docker). Covers admin auth, bank upload
 * validation, joining, answer rules, scoring, tie-breaking, timeouts, concurrency and final results.
 * WebSocket delivery is exercised by loadtest/simulate.mjs.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class GameFlowTest {
    /**
     * Database: set TEST_DB_URL / TEST_DB_USER / TEST_DB_PASSWORD to use any PostgreSQL you already have
     * (use a throwaway database). Without them the test starts PostgreSQL in Docker via Testcontainers.
     */
    static PostgreSQLContainer<?> pg;

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        String url = System.getenv("TEST_DB_URL");
        if (url != null && !url.isBlank()) {
            r.add("spring.datasource.url", () -> url);
            r.add("spring.datasource.username", () -> System.getenv().getOrDefault("TEST_DB_USER", "postgres"));
            r.add("spring.datasource.password", () -> System.getenv().getOrDefault("TEST_DB_PASSWORD", ""));
        } else {
            pg = new PostgreSQLContainer<>("postgres:16-alpine");
            pg.start();
            r.add("spring.datasource.url", pg::getJdbcUrl);
            r.add("spring.datasource.username", pg::getUsername);
            r.add("spring.datasource.password", pg::getPassword);
        }
        r.add("app.jwt-secret", () -> "test-secret-test-secret-test-secret-123456");
        r.add("app.admin-email", () -> "admin@test.dev");
        r.add("app.admin-password", () -> "correct-horse-battery");
    }

    /** Controllable clock so timeouts are tested without waiting 60 real seconds. */
    static class MutableClock extends Clock {
        volatile Duration offset = Duration.ZERO;
        @Override public Instant now() { return Instant.now().plus(offset); }
    }

    @TestConfiguration
    static class Cfg { @Bean @Primary MutableClock testClock() { return new MutableClock(); } }

    @Autowired TestRestTemplate rest;
    @Autowired MutableClock clock;
    @Autowired GameFacade facade;
    final ObjectMapper om = new ObjectMapper();

    private ResponseEntity<String> call(HttpMethod m, String path, Object body, Map<String, String> headers) {
        HttpHeaders h = new HttpHeaders();
        headers.forEach(h::add);
        if (body != null && !(body instanceof MultiValueMap)) h.setContentType(MediaType.APPLICATION_JSON);
        return rest.exchange(path, m, new HttpEntity<>(body, h), String.class);
    }
    private JsonNode json(ResponseEntity<String> r) throws Exception { return om.readTree(r.getBody()); }

    private ResponseEntity<String> upload(String path, String token, String filename, String content) {
        MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        form.add("file", new ByteArrayResource(content.getBytes()) { @Override public String getFilename() { return filename; } });
        HttpHeaders h = new HttpHeaders();
        h.setContentType(MediaType.MULTIPART_FORM_DATA);
        h.setBearerAuth(token);
        return rest.exchange(path, HttpMethod.POST, new HttpEntity<>(form, h), String.class);
    }

    private String join(String code, String name) throws Exception {
        ResponseEntity<String> r = call(HttpMethod.POST, "/api/join", Map.of("code", code, "name", name), Map.of());
        assertEquals(HttpStatus.OK, r.getStatusCode(), r.getBody());
        return json(r).get("token").asText();
    }
    private JsonNode state(String code, String token) throws Exception {
        ResponseEntity<String> r = call(HttpMethod.GET, "/api/play/state", null, Map.of("X-Player-Token", token));
        assertEquals(HttpStatus.OK, r.getStatusCode());
        return json(r);
    }
    private ResponseEntity<String> answer(String token, long qid, int opt) {
        return call(HttpMethod.POST, "/api/play/answer", Map.of("questionId", qid, "optionIndex", opt), Map.of("X-Player-Token", token));
    }

    @Test
    void fullGame() throws Exception {
        // --- security: admin API rejects anonymous callers and bad credentials
        assertEquals(HttpStatus.UNAUTHORIZED, call(HttpMethod.GET, "/api/admin/quizzes", null, Map.of()).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, call(HttpMethod.POST, "/api/admin/login",
                Map.of("email", "admin@test.dev", "password", "wrong-password"), Map.of()).getStatusCode());
        ResponseEntity<String> login = call(HttpMethod.POST, "/api/admin/login",
                Map.of("email", "admin@test.dev", "password", "correct-horse-battery"), Map.of());
        assertEquals(HttpStatus.OK, login.getStatusCode());
        String jwt = json(login).get("token").asText();
        Map<String, String> admin = Map.of("Authorization", "Bearer " + jwt);

        // --- quiz + question bank validation
        long quizId = json(call(HttpMethod.POST, "/api/admin/quizzes", Map.of("title", "T", "timerSeconds", 60), admin)).get("id").asLong();
        String dup = "[{\"id\":\"a\",\"question\":\"x\",\"options\":[\"1\",\"2\",\"3\",\"4\"],\"correctAnswer\":\"1\"},"
                + "{\"id\":\"a\",\"question\":\"y\",\"options\":[\"1\",\"2\",\"3\",\"4\"],\"correctAnswer\":\"2\"}]";
        ResponseEntity<String> bad = upload("/api/admin/quizzes/" + quizId + "/questions", jwt, "bad.json", dup);
        assertEquals(HttpStatus.BAD_REQUEST, bad.getStatusCode());
        assertTrue(json(bad).get("errors").get(0).asText().contains("duplicate"));
        String good = "{\"questions\":[{\"question\":\"Capital of India?\",\"options\":[\"Mumbai\",\"New Delhi\",\"Hyderabad\",\"Chennai\"],\"correctAnswer\":\"New Delhi\"},"
                + "{\"question\":\"2+2?\",\"options\":[\"3\",\"4\",\"5\",\"6\"],\"correctAnswer\":\"4\"}]}";
        assertEquals(HttpStatus.OK, upload("/api/admin/quizzes/" + quizId + "/questions", jwt, "good.json", good).getStatusCode());
        assertEquals(2, json(call(HttpMethod.GET, "/api/admin/quizzes/" + quizId + "/questions", null, admin)).size());

        // --- session + concurrent joining + duplicate names
        JsonNode sess = json(call(HttpMethod.POST, "/api/admin/quizzes/" + quizId + "/sessions", Map.of("timerSeconds", 60), admin));
        long sid = sess.get("id").asLong();
        String code = sess.get("joinCode").asText();
        ExecutorService pool = Executors.newFixedThreadPool(8);
        List<Future<String>> joins = new ArrayList<>();
        for (String n : List.of("Asha", "Ravi", "Kiran")) joins.add(pool.submit(() -> join(code, n)));
        String tAsha = joins.get(0).get(), tRavi = joins.get(1).get(), tKiran = joins.get(2).get();
        assertEquals(HttpStatus.CONFLICT, call(HttpMethod.POST, "/api/join", Map.of("code", code, "name", "asha"), Map.of()).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST, call(HttpMethod.POST, "/api/join", Map.of("code", code, "name", "<script>"), Map.of()).getStatusCode());

        // --- lobby: players may not start; admin must
        assertEquals("LOBBY", state(code, tAsha).get("phase").asText());
        assertEquals(HttpStatus.UNAUTHORIZED, call(HttpMethod.POST, "/api/admin/sessions/" + sid + "/start", null, Map.of()).getStatusCode());
        assertEquals(HttpStatus.UNAUTHORIZED, call(HttpMethod.POST, "/api/admin/sessions/" + sid + "/start", null, Map.of("X-Player-Token", tAsha)).getStatusCode());

        // --- question 1: the player payload must never contain the answer
        assertEquals(HttpStatus.OK, call(HttpMethod.POST, "/api/admin/sessions/" + sid + "/start", null, admin).getStatusCode());
        Thread.sleep(org.nimbus.livequiz.service.GameService.INTRO_MS + 300); // "Get ready" intro: the clock starts after it
        ResponseEntity<String> raw = call(HttpMethod.GET, "/api/play/state", null, Map.of("X-Player-Token", tAsha));
        assertFalse(raw.getBody().contains("correctIndex"), "correct answer leaked while question active");
        JsonNode st = json(raw);
        assertEquals("QUESTION", st.get("phase").asText());
        long q1 = st.get("question").get("id").asLong();

        assertEquals(HttpStatus.OK, answer(tAsha, q1, 1).getStatusCode());                 // correct (New Delhi)
        assertEquals(HttpStatus.CONFLICT, answer(tAsha, q1, 1).getStatusCode());           // duplicate
        assertEquals(HttpStatus.OK, answer(tRavi, q1, 0).getStatusCode());                 // wrong
        assertEquals(HttpStatus.BAD_REQUEST, answer(tKiran, q1, 7).getStatusCode());       // invalid option
        assertEquals(HttpStatus.CONFLICT, answer(tKiran, q1 + 999, 1).getStatusCode());    // wrong question
        assertEquals("ANSWERED", state(code, tAsha).get("phase").asText());

        // --- timeout: Kiran never answered; after the deadline submissions are refused
        clock.offset = Duration.ofSeconds(61);
        assertEquals(HttpStatus.CONFLICT, answer(tKiran, q1, 1).getStatusCode());
        facade.completeQuestion(sid, 0);       // what the server timer does at the deadline
        facade.completeQuestion(sid, 0);       // idempotent: a second trigger must change nothing
        JsonNode done = state(code, tAsha);
        assertEquals("REVEAL", done.get("phase").asText());
        assertEquals(1, done.get("correctIndex").asInt());

        JsonNode top = json(call(HttpMethod.GET, "/api/admin/sessions/" + sid, null, admin)).get("top");
        assertEquals("Asha", top.get(0).get("name").asText());
        int ashaScore = top.get(0).get("score").asInt();
        assertTrue(ashaScore >= 500 && ashaScore <= 560, "score " + ashaScore);
        assertEquals("Ravi", top.get(1).get("name").asText());   // answered (less time) beats skipped
        assertEquals("Kiran", top.get(2).get("name").asText());
        assertEquals(0, top.get(1).get("score").asInt());
        assertEquals(0, top.get(2).get("score").asInt());

        // --- late answer after completion cannot change scores
        assertEquals(HttpStatus.CONFLICT, answer(tKiran, q1, 1).getStatusCode());

        // --- question 2 with simultaneous submissions
        clock.offset = Duration.ZERO;
        assertEquals(HttpStatus.OK, call(HttpMethod.POST, "/api/admin/sessions/" + sid + "/next", null, admin).getStatusCode());
        long q2 = state(code, tAsha).get("question").get("id").asLong();
        List<Future<HttpStatus>> sub = new ArrayList<>();
        for (String t : List.of(tAsha, tRavi, tKiran)) sub.add(pool.submit(() -> (HttpStatus) answer(t, q2, 1).getStatusCode()));
        for (Future<HttpStatus> f : sub) assertEquals(HttpStatus.OK, f.get());
        facade.completeQuestion(sid, 1);

        JsonNode top2 = json(call(HttpMethod.GET, "/api/admin/sessions/" + sid, null, admin)).get("top");
        int sum = 0;
        for (JsonNode r : top2) sum += r.get("score").asInt();
        assertTrue(sum >= 500 * 4 && sum <= 560 * 4, "scores sum " + sum);   // 4 correct answers total

        // --- finish
        assertEquals(HttpStatus.OK, call(HttpMethod.POST, "/api/admin/sessions/" + sid + "/next", null, admin).getStatusCode());
        JsonNode fin = state(code, tKiran);
        assertEquals("FINISHED", fin.get("phase").asText());
        assertEquals(3, fin.get("me").get("totalPlayers").asInt());
        assertEquals(HttpStatus.CONFLICT, call(HttpMethod.POST, "/api/join", Map.of("code", code, "name", "Late"), Map.of()).getStatusCode());
        JsonNode hist = json(call(HttpMethod.GET, "/api/admin/history", null, admin));
        assertTrue(hist.size() >= 1);
        assertEquals(sid, hist.get(0).get("id").asLong());
        assertEquals(3, hist.get(0).get("playerCount").asInt());
        assertEquals(3, hist.get(0).get("top").size());
        pool.shutdownNow();
    }
}
