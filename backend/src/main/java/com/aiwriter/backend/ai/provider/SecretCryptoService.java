package com.aiwriter.backend.ai.provider;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.security.MessageDigest;
import java.util.Base64;

@Service
public class SecretCryptoService {
    private final SecretKeySpec key; private final SecureRandom random = new SecureRandom();
    public SecretCryptoService(@Value("${aiwriter.security.encryption-key}") String raw) {
        try { key = new SecretKeySpec(MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8)), "AES"); }
        catch (Exception e) { throw new IllegalStateException("Encryption key could not be derived", e); }
    }
    public String encrypt(String value) {
        try { byte[] iv = new byte[12]; random.nextBytes(iv); Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(128, iv)); byte[] encrypted = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)); byte[] packed = new byte[iv.length + encrypted.length]; System.arraycopy(iv, 0, packed, 0, iv.length); System.arraycopy(encrypted, 0, packed, iv.length, encrypted.length); return Base64.getEncoder().encodeToString(packed); } catch (Exception e) { throw new IllegalStateException("Secret encryption failed", e); }
    }
    public String decrypt(String value) {
        try { byte[] packed = Base64.getDecoder().decode(value); byte[] iv = java.util.Arrays.copyOfRange(packed, 0, 12); byte[] encrypted = java.util.Arrays.copyOfRange(packed, 12, packed.length); Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding"); cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, iv)); return new String(cipher.doFinal(encrypted), StandardCharsets.UTF_8); } catch (Exception e) { throw new IllegalStateException("Secret decryption failed", e); }
    }
}
