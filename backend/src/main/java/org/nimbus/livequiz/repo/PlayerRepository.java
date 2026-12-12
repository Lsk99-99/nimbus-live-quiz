package org.nimbus.livequiz.repo;

import java.util.List;
import java.util.Optional;
import org.nimbus.livequiz.domain.Player;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlayerRepository extends JpaRepository<Player, Long> {
    Optional<Player> findByTokenHash(String tokenHash);
    List<Player> findBySessionIdOrderByIdAsc(Long sessionId);
    long countBySessionId(Long sessionId);
    boolean existsBySessionIdAndDisplayNameIgnoreCase(Long sessionId, String displayName);
}
