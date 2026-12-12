package org.nimbus.livequiz.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import org.nimbus.livequiz.domain.Player;
import org.nimbus.livequiz.repo.PlayerRepository;
import org.springframework.stereotype.Service;

/** Player tokens are random 256-bit values; only their SHA-256 is stored. */
@Service
public class PlayerAuth {
    private static final SecureRandom RNG = new SecureRandom();
    private final PlayerRepository players;
    public PlayerAuth(PlayerRepository players) { this.players = players; }

    public static String newToken() {
        byte[] b = new byte[32];
        RNG.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    public static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    public Optional<Player> resolve(String token) {
        if (token == null || token.isBlank() || token.length() > 100) return Optional.empty();
        return players.findByTokenHash(hash(token));
    }

    public Player require(String token) {
        return resolve(token).orElseThrow(() -> new GameException(org.springframework.http.HttpStatus.UNAUTHORIZED, "BAD_TOKEN", "Please rejoin the game"));
    }
}
