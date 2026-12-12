package com.aiwriter.backend.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

@Component
@Profile("prod")
public class ProductionConfigValidator {
    public ProductionConfigValidator(
            @Value("${AIWRITER_DB_URL}") String dbUrl,
            @Value("${AIWRITER_DB_USERNAME}") String dbUser,
            @Value("${AIWRITER_DB_PASSWORD}") String dbPassword,
            @Value("${AIWRITER_JWT_PRIVATE_KEY_B64}") String jwtPrivate,
            @Value("${AIWRITER_JWT_PUBLIC_KEY_B64}") String jwtPublic,
            @Value("${AIWRITER_ENCRYPTION_KEY}") String encryptionKey) {
        require("AIWRITER_DB_URL", dbUrl);
        require("AIWRITER_DB_USERNAME", dbUser);
        require("AIWRITER_DB_PASSWORD", dbPassword);
        require("AIWRITER_JWT_PRIVATE_KEY_B64", jwtPrivate);
        require("AIWRITER_JWT_PUBLIC_KEY_B64", jwtPublic);
        require("AIWRITER_ENCRYPTION_KEY", encryptionKey);
        if (encryptionKey.length() < 32) throw new IllegalStateException("AIWRITER_ENCRYPTION_KEY must contain at least 32 characters");
    }
    private static void require(String name, String value) { if (value == null || value.isBlank()) throw new IllegalStateException(name + " is required in prod profile"); }
}
