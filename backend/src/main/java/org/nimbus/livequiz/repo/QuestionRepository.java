package org.nimbus.livequiz.repo;

import java.util.List;
import java.util.Optional;
import org.nimbus.livequiz.domain.Question;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface QuestionRepository extends JpaRepository<Question, Long> {
    List<Question> findByQuizIdOrderByPosition(Long quizId);
    Optional<Question> findByQuizIdAndPosition(Long quizId, int position);
    long countByQuizId(Long quizId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from Question q where q.quizId = :quizId")
    void deleteByQuizId(Long quizId);
}
