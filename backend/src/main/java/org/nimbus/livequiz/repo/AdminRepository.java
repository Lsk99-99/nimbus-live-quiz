package org.nimbus.livequiz.repo;

import java.util.Optional;
import org.nimbus.livequiz.domain.Admin;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AdminRepository extends JpaRepository<Admin, Long> {
    Optional<Admin> findByEmailIgnoreCase(String email);
}
