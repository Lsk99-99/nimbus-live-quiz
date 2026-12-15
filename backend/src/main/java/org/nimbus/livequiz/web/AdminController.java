package org.nimbus.livequiz.web;

import jakarta.validation.Valid;
import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.nimbus.livequiz.bank.BankResult;
import org.nimbus.livequiz.security.AdminPrincipal;
import org.nimbus.livequiz.service.GameFacade;
import org.nimbus.livequiz.service.GameException;
import org.nimbus.livequiz.service.QuizService;
import org.nimbus.livequiz.service.StateService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private final QuizService quizzes;
    private final GameFacade game;
    private final StateService state;

    public AdminController(QuizService quizzes, GameFacade game, StateService state) {
        this.quizzes = quizzes; this.game = game; this.state = state;
    }

    @GetMapping("/quizzes")
    public List<Map<String, Object>> list(@AuthenticationPrincipal AdminPrincipal a) { return quizzes.list(a.id()); }

    @PostMapping("/quizzes")
    public Map<String, Object> create(@AuthenticationPrincipal AdminPrincipal a, @Valid @RequestBody Dto.CreateQuiz b) {
        return quizzes.create(a.id(), b.title(), b.timerSeconds());
    }

    @DeleteMapping("/quizzes/{id}")
    public ResponseEntity<Void> delete(@AuthenticationPrincipal AdminPrincipal a, @PathVariable long id) {
        quizzes.delete(a.id(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/quizzes/{id}/questions/validate")
    public Map<String, Object> validate(@AuthenticationPrincipal AdminPrincipal a, @PathVariable long id,
                                        @RequestParam("file") MultipartFile file) throws IOException {
        quizzes.preview(a.id(), id); // ownership check
        return bankBody(quizzes.validate(file.getOriginalFilename(), file.getBytes()));
    }

    @PostMapping("/quizzes/{id}/questions")
    public ResponseEntity<Map<String, Object>> upload(@AuthenticationPrincipal AdminPrincipal a, @PathVariable long id,
                                                      @RequestParam("file") MultipartFile file) throws IOException {
        BankResult r = quizzes.uploadQuestions(a.id(), id, file.getOriginalFilename(), file.getBytes());
        return ResponseEntity.status(r.ok() ? HttpStatus.OK : HttpStatus.BAD_REQUEST).body(bankBody(r));
    }

    @GetMapping("/quizzes/{id}/questions")
    public List<Map<String, Object>> preview(@AuthenticationPrincipal AdminPrincipal a, @PathVariable long id) {
        return quizzes.preview(a.id(), id);
    }

    @PostMapping("/quizzes/{id}/sessions")
    public Map<String, Object> createSession(@AuthenticationPrincipal AdminPrincipal a, @PathVariable long id,
                                             @Valid @RequestBody(required = false) Dto.CreateSession b) {
        return quizzes.createSession(a.id(), id, b == null ? null : b.timerSeconds());
    }

    @GetMapping("/quizzes/{id}/sessions")
    public List<Map<String, Object>> sessions(@AuthenticationPrincipal AdminPrincipal a, @PathVariable long id) {
        return quizzes.sessionsOf(a.id(), id);
    }

    @GetMapping("/history")
    public List<Map<String, Object>> history(@AuthenticationPrincipal AdminPrincipal a) {
        return state.history(a.id());
    }

    @GetMapping("/sessions/{id}")
    public Map<String, Object> session(@AuthenticationPrincipal AdminPrincipal a, @PathVariable long id) {
        return state.forAdmin(a.id(), id);
    }

    @PostMapping("/sessions/{id}/start")
    public Map<String, Object> start(@AuthenticationPrincipal AdminPrincipal a, @PathVariable long id) {
        game.start(a.id(), id);
        return state.forAdmin(a.id(), id);
    }

    @PostMapping("/sessions/{id}/next")
    public Map<String, Object> next(@AuthenticationPrincipal AdminPrincipal a, @PathVariable long id) {
        game.next(a.id(), id);
        return state.forAdmin(a.id(), id);
    }

    @PostMapping("/sessions/{id}/finish")
    public Map<String, Object> finish(@AuthenticationPrincipal AdminPrincipal a, @PathVariable long id) {
        game.finish(a.id(), id);
        return state.forAdmin(a.id(), id);
    }

    private static Map<String, Object> bankBody(BankResult r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ok", r.ok());
        m.put("count", r.questions().size());
        m.put("errors", r.errors());
        return m;
    }
}
