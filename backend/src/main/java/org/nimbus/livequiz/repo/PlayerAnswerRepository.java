package org.nimbus.livequiz.repo;

import java.util.List;
import java.util.Optional;
import org.nimbus.livequiz.domain.PlayerAnswer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface PlayerAnswerRepository extends JpaRepository<PlayerAnswer, Long> {
    boolean existsByPlayerIdAndQuestionId(Long playerId, Long questionId);
    Optional<PlayerAnswer> findByPlayerIdAndQuestionId(Long playerId, Long questionId);
    long countByQuestionId(Long questionId);
    List<PlayerAnswer> findByQuestionId(Long questionId);

    @Query("select a.playerId from PlayerAnswer a where a.questionId = :questionId")
    List<Long> findPlayerIdsByQuestionId(Long questionId);

    @Query("select a.optionIndex, count(a) from PlayerAnswer a where a.questionId = :questionId group by a.optionIndex")
    List<Object[]> optionCounts(Long questionId);
}
