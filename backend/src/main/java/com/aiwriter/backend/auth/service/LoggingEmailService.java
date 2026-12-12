package com.aiwriter.backend.auth.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;

@Service
@Profile("!prod")
public class LoggingEmailService implements EmailService {
    private static final Logger log = LoggerFactory.getLogger(LoggingEmailService.class);

    @Override
    public void sendVerification(String email, String token) {
        log.info("Email verification requested for {}. Development token is available to local tooling.", email);
    }

    @Override
    public void sendPasswordReset(String email, String token) {
        log.info("Password reset requested for {}. Development token is available to local tooling.", email);
    }
}
