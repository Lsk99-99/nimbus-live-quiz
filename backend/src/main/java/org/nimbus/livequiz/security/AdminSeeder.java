package org.nimbus.livequiz.security;

import org.nimbus.livequiz.domain.Admin;
import org.nimbus.livequiz.repo.AdminRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

/** Creates the first admin from environment variables; credentials never live in code or the repo. */
@Component
public class AdminSeeder implements ApplicationRunner {
    private final AdminRepository admins;
    private final PasswordEncoder encoder;
    private final String email, password;

    public AdminSeeder(AdminRepository admins, PasswordEncoder encoder,
                       @Value("${app.admin-email}") String email, @Value("${app.admin-password}") String password) {
        this.admins = admins; this.encoder = encoder; this.email = email; this.password = password;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (admins.findByEmailIgnoreCase(email).isPresent()) return;
        if (password == null || password.length() < 10)
            throw new IllegalStateException("ADMIN_PASSWORD must be at least 10 characters");
        admins.save(new Admin(email.trim().toLowerCase(), encoder.encode(password)));
    }
}
