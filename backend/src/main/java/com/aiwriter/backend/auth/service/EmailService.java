package com.aiwriter.backend.auth.service;

import java.util.UUID;

/** Email delivery boundary. Replace the logging implementation with SMTP or a provider adapter in production. */
public interface EmailService {
    void sendVerification(String email, String token);
    void sendPasswordReset(String email, String token);
}
