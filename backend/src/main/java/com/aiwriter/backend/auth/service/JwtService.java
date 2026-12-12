package com.aiwriter.backend.auth.service;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.UUID;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;

@Service
public class JwtService {
    private final PrivateKey privateKey;
    private final PublicKey publicKey;
    private final Duration accessLifetime;

    public JwtService(@Value("${aiwriter.security.jwt-private-key:}") String privateKeyBase64,
                      @Value("${aiwriter.security.jwt-public-key:}") String publicKeyBase64,
                      @Value("${aiwriter.security.jwt-key-dir:data/aiwriter-keys}") String keyDir,
                      @Value("${aiwriter.security.access-token-minutes:30}") long accessMinutes) {
        try {
            if (!privateKeyBase64.isBlank() && !publicKeyBase64.isBlank()) {
                KeyFactory factory = KeyFactory.getInstance("RSA");
                this.privateKey = factory.generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(privateKeyBase64)));
                this.publicKey = factory.generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(publicKeyBase64)));
            } else {
                Path directory = Paths.get(keyDir);
                Path privatePath = directory.resolve("jwt-private.b64");
                Path publicPath = directory.resolve("jwt-public.b64");
                KeyFactory factory = KeyFactory.getInstance("RSA");
                if (Files.exists(privatePath) && Files.exists(publicPath)) {
                    this.privateKey = factory.generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(Files.readString(privatePath).trim())));
                    this.publicKey = factory.generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(Files.readString(publicPath).trim())));
                } else {
                    KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
                    generator.initialize(2048);
                    KeyPair pair = generator.generateKeyPair();
                    Files.createDirectories(directory);
                    Files.writeString(privatePath, Base64.getEncoder().encodeToString(pair.getPrivate().getEncoded()));
                    Files.writeString(publicPath, Base64.getEncoder().encodeToString(pair.getPublic().getEncoded()));
                    this.privateKey = pair.getPrivate();
                    this.publicKey = pair.getPublic();
                }
            }
        } catch (Exception e) { throw new IllegalStateException("JWT RSA keys could not be loaded", e); }
        this.accessLifetime = Duration.ofMinutes(accessMinutes);
    }

    public String issueAccessToken(UUID userId, String email) {
        Instant now = Instant.now();
        return Jwts.builder().subject(userId.toString()).claim("email", email)
                .issuedAt(Date.from(now)).expiration(Date.from(now.plus(accessLifetime)))
                .signWith(privateKey, Jwts.SIG.RS256).compact();
    }

    public UUID parseUserId(String token) {
        Claims claims = Jwts.parser().verifyWith(publicKey).build().parseSignedClaims(token).getPayload();
        return UUID.fromString(claims.getSubject());
    }
}
