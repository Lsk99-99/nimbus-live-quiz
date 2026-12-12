package org.nimbus.livequiz.repo;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.nimbus.livequiz.domain.QuizSession;
import org.nimbus.livequiz.domain.SessionStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface QuizSessionRepository extends JpaRepository<QuizSession, Long> {
    Optional<QuizSession> findByJoinCode(String joinCode);
    boolean existsByQuizId(Long quizId);
    List<QuizSession> findByQuizIdOrderByIdDesc(Long quizId);
    List<QuizSession> findByStatus(SessionStatus status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from QuizSession s where s.id = :id")
    Optional<QuizSession> lockById(Long id);
}
