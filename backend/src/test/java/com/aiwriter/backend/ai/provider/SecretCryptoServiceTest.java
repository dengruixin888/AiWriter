package com.aiwriter.backend.ai.provider;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

class SecretCryptoServiceTest {
    @Test
    void encryptsAndDecryptsWithoutReturningPlaintext() {
        SecretCryptoService crypto = new SecretCryptoService("a-development-encryption-key-that-is-long-enough");
        String encrypted = crypto.encrypt("provider-api-key");
        assertNotEquals("provider-api-key", encrypted);
        assertEquals("provider-api-key", crypto.decrypt(encrypted));
    }
}
