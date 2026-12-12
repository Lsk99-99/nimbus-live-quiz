package org.nimbus.livequiz.repo;

import java.util.List;
import java.util.Optional;
import org.nimbus.livequiz.domain.Quiz;
import org.springframework.data.jpa.repository.JpaRepository;

public interface QuizRepository extends JpaRepository<Quiz, Long> {
    List<Quiz> findByAdminIdOrderByIdDesc(Long adminId);
    Optional<Quiz> findByIdAndAdminId(Long id, Long adminId);
}
