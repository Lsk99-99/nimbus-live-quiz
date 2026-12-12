package org.nimbus.livequiz.web;

import jakarta.validation.Valid;
import java.util.Map;
import org.nimbus.livequiz.domain.Player;
import org.nimbus.livequiz.service.GameFacade;
import org.nimbus.livequiz.service.JoinService;
import org.nimbus.livequiz.service.PlayerAuth;
import org.nimbus.livequiz.service.StateService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api")
public class PlayerController {
    private final JoinService join;
    private final PlayerAuth auth;
    private final StateService state;
    private final GameFacade game;

    public PlayerController(JoinService join, PlayerAuth auth, StateService state, GameFacade game) {
        this.join = join; this.auth = auth; this.state = state; this.game = game;
    }

    @GetMapping("/sessions/{code}")
    public Map<String, Object> info(@PathVariable String code) { return join.info(code); }

    @PostMapping("/join")
    public Map<String, Object> join(@Valid @RequestBody Dto.Join b) { return join.join(b.code(), b.name()); }

    @GetMapping("/play/state")
    public Map<String, Object> state(@RequestHeader(value = "X-Player-Token", required = false) String token) {
        Player p = auth.require(token);
        return state.forPlayer(p);
    }

    @PostMapping("/play/answer")
    public Map<String, Object> answer(@RequestHeader(value = "X-Player-Token", required = false) String token,
                                      @Valid @RequestBody Dto.Answer b) {
        Player p = auth.require(token);
        game.submit(p.getId(), b.questionId(), b.optionIndex());
        return Map.of("ok", true);
    }
}
