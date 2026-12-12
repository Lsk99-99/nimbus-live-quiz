package org.nimbus.livequiz.web;

import jakarta.validation.Valid;
import java.util.Map;
import org.nimbus.livequiz.domain.Admin;
import org.nimbus.livequiz.repo.AdminRepository;
import org.nimbus.livequiz.security.AdminPrincipal;
import org.nimbus.livequiz.security.JwtService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin")
public class AuthController {
    private final AdminRepository admins;
    private final PasswordEncoder encoder;
    private final JwtService jwt;
    private final String dummyHash;

    public AuthController(AdminRepository admins, PasswordEncoder encoder, JwtService jwt) {
        this.admins = admins; this.encoder = encoder; this.jwt = jwt;
        this.dummyHash = encoder.encode("not-a-real-password");
    }

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody Dto.Login body) {
        Admin a = admins.findByEmailIgnoreCase(body.email().trim()).orElse(null);
        // always run one bcrypt check so response time does not reveal whether the email exists
        boolean ok = encoder.matches(body.password(), a != null ? a.getPasswordHash() : dummyHash) && a != null;
        if (!ok) return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                .body(Map.of("error", "BAD_CREDENTIALS", "message", "Invalid email or password"));
        return ResponseEntity.ok(Map.of("token", jwt.issue(a.getId(), a.getEmail()), "email", a.getEmail()));
    }

    @GetMapping("/me")
    public Map<String, Object> me(@AuthenticationPrincipal AdminPrincipal p) {
        return Map.of("id", p.id(), "email", p.email());
    }
}
