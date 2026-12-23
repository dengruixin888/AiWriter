package com.aiwriter.backend.auth.controller;

import com.aiwriter.backend.auth.service.JwtService;
import com.aiwriter.backend.auth.service.EmailService;
import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.common.ApiException;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Value;
import jakarta.validation.Valid;

import java.security.MessageDigest;
import java.util.HexFormat;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {
    private final JdbcTemplate jdbc; private final PasswordEncoder passwords; private final JwtService jwt; private final long refreshDays;
    private final EmailService emailService; private final AuditService audit; private final boolean requireEmailVerification; private final boolean exposeDevToken;
    public AuthController(JdbcTemplate jdbc, PasswordEncoder passwords, JwtService jwt,
                          EmailService emailService, AuditService audit,
                          @Value("${aiwriter.security.refresh-token-days:30}") long refreshDays,
                          @Value("${aiwriter.auth.require-email-verification:false}") boolean requireEmailVerification,
                          @Value("${aiwriter.auth.expose-dev-token:false}") boolean exposeDevToken) {
        this.jdbc = jdbc; this.passwords = passwords; this.jwt = jwt; this.refreshDays = refreshDays;
        this.emailService = emailService; this.audit = audit;
        this.requireEmailVerification = requireEmailVerification; this.exposeDevToken = exposeDevToken;
    }

    public record RegisterRequest(@Email @NotBlank String email, @NotBlank @Size(min = 8, max = 128) String password, @NotBlank String displayName) { }
    public record LoginRequest(@Email @NotBlank String email, @NotBlank String password) { }
    public record TokenRequest(@NotBlank String token) { }
    public record EmailRequest(@Email @NotBlank String email) { }
    public record ResetPasswordRequest(@NotBlank String token, @NotBlank @Size(min = 8, max = 128) String password) { }

    @PostMapping("/register")
    @Transactional
    public Map<String, Object> register(@Valid @RequestBody RegisterRequest request) {
        String email = request.email().trim().toLowerCase(java.util.Locale.ROOT);
        if (!jdbc.query("select id from app_user where email = ?", (rs, row) -> rs.getObject(1), email).isEmpty()) throw ApiException.conflict("EMAIL_EXISTS", "Email already registered");
        UUID id = UUID.randomUUID();
        jdbc.update("insert into app_user(id, email, password_hash, display_name) values (?, ?, ?, ?)", id, email, passwords.encode(request.password()), request.displayName().trim());
        jdbc.update("insert into user_subscription(user_id, plan_id, status) select ?, id, 'ACTIVE' from subscription_plan where plan_key = 'free'", id);
        String verificationToken = issueActionToken(id, "EMAIL_VERIFY", 24);
        if (requireEmailVerification) {
            try {
                emailService.sendVerification(email, verificationToken);
            } catch (org.springframework.mail.MailException error) {
                throw new ApiException("VERIFICATION_DELIVERY_FAILED",
                        "Verification email could not be sent. Please try again later.",
                        org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE);
            }
        }
        audit.record("AUTH_REGISTER", id, null, id, Map.of("email", email));
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("emailVerificationRequired", requireEmailVerification);
        if (!requireEmailVerification) response.putAll(tokenResponse(id, email));
        if (exposeDevToken) response.put("verificationToken", verificationToken);
        return response;
    }

    @PostMapping("/login")
    @Transactional
    public Map<String, Object> login(@Valid @RequestBody LoginRequest request) {
        var rows = jdbc.query("select id, email, password_hash, email_verified_at, failed_login_attempts, locked_until from app_user where email = ?", (rs, row) -> { Map<String, Object> value = new java.util.HashMap<>(); value.put("id", rs.getObject("id", UUID.class)); value.put("email", rs.getString("email")); value.put("hash", rs.getString("password_hash")); value.put("verified", rs.getObject("email_verified_at")); value.put("failed", rs.getInt("failed_login_attempts")); value.put("lockedUntil", rs.getObject("locked_until")); return value; }, request.email().trim().toLowerCase(java.util.Locale.ROOT));
        if (rows.isEmpty()) throw new ApiException("AUTH_FAILED", "Invalid credentials", org.springframework.http.HttpStatus.UNAUTHORIZED);
        UUID userId = (UUID) rows.getFirst().get("id");
        Object lockedUntil = rows.getFirst().get("lockedUntil");
        if (lockedUntil != null && ((java.time.OffsetDateTime) lockedUntil).isAfter(java.time.OffsetDateTime.now())) throw new ApiException("ACCOUNT_LOCKED", "Account temporarily locked", org.springframework.http.HttpStatus.TOO_MANY_REQUESTS);
        if (!passwords.matches(request.password(), (String) rows.getFirst().get("hash"))) {
            int failed = ((Integer) rows.getFirst().get("failed")) + 1;
            if (failed >= 5) jdbc.update("update app_user set failed_login_attempts = 0, locked_until = now() + interval '15 minutes' where id = ?", userId);
            else jdbc.update("update app_user set failed_login_attempts = ? where id = ?", failed, userId);
            throw new ApiException("AUTH_FAILED", "Invalid credentials", org.springframework.http.HttpStatus.UNAUTHORIZED);
        }
        jdbc.update("update app_user set failed_login_attempts = 0, locked_until = null where id = ?", userId);
        if (requireEmailVerification && rows.getFirst().get("verified") == null) throw new ApiException("EMAIL_NOT_VERIFIED", "Email verification is required", org.springframework.http.HttpStatus.FORBIDDEN);
        audit.record("AUTH_LOGIN", userId, null, userId, Map.of());
        return tokenResponse(userId, (String) rows.getFirst().get("email"));
    }

    @PostMapping("/verify-email")
    @Transactional
    public Map<String, Object> verifyEmail(@Valid @RequestBody TokenRequest request) {
        UUID userId = consumeActionToken(request.token(), "EMAIL_VERIFY");
        jdbc.update("update app_user set email_verified_at = coalesce(email_verified_at, now()), updated_at = now() where id = ?", userId);
        audit.record("AUTH_EMAIL_VERIFIED", userId, null, userId, Map.of());
        return Map.of("verified", true);
    }

    @PostMapping("/resend-verification")
    @Transactional
    public Map<String, Object> resendVerification(@RequestAttribute(value = "userId", required = false) UUID userId, @RequestBody(required = false) EmailRequest request) {
        String email = userId == null ? (request == null || request.email() == null ? "" : request.email().trim().toLowerCase(java.util.Locale.ROOT)) : jdbc.query("select email from app_user where id = ? and email_verified_at is null", (rs, row) -> rs.getString(1), userId).stream().findFirst().orElse("");
        var users = jdbc.query("select id from app_user where email = ? and email_verified_at is null", (rs, row) -> rs.getObject(1, UUID.class), email);
        if (!users.isEmpty()) emailService.sendVerification(email, issueActionToken(users.getFirst(), "EMAIL_VERIFY", 24));
        return Map.of("sent", true);
    }

    @PostMapping("/request-password-reset")
    @Transactional
    public Map<String, Object> requestPasswordReset(@Valid @RequestBody EmailRequest request) {
        String email = request.email().trim().toLowerCase(java.util.Locale.ROOT);
        var users = jdbc.query("select id from app_user where email = ?", (rs, row) -> rs.getObject(1, UUID.class), email);
        if (!users.isEmpty()) emailService.sendPasswordReset(email, issueActionToken(users.getFirst(), "PASSWORD_RESET", 1));
        return Map.of("accepted", true);
    }

    @PostMapping("/reset-password")
    @Transactional
    public Map<String, Object> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        UUID userId = consumeActionToken(request.token(), "PASSWORD_RESET");
        jdbc.update("update app_user set password_hash = ?, failed_login_attempts = 0, locked_until = null, updated_at = now() where id = ?", passwords.encode(request.password()), userId);
        jdbc.update("update refresh_token set revoked_at = now() where user_id = ? and revoked_at is null", userId);
        audit.record("AUTH_PASSWORD_RESET", userId, null, userId, Map.of());
        return Map.of("reset", true);
    }

    @PostMapping("/refresh")
    @Transactional
    public Map<String, Object> refresh(@RequestBody Map<String, String> request) {
        String refreshToken = request.get("refreshToken");
        if (refreshToken == null || refreshToken.isBlank()) throw new ApiException("AUTH_FAILED", "Refresh token is required", org.springframework.http.HttpStatus.UNAUTHORIZED);
        String tokenHash = sha256(refreshToken);
        var rows = jdbc.query("select r.id, u.id as user_id, u.email from refresh_token r join app_user u on u.id = r.user_id where r.token_hash = ? and r.revoked_at is null and r.expires_at > now() for update of r", (rs, row) -> Map.of("tokenId", rs.getObject("id", UUID.class), "userId", rs.getObject("user_id", UUID.class), "email", rs.getString("email")), tokenHash);
        if (rows.isEmpty()) throw new ApiException("AUTH_FAILED", "Refresh token is invalid or expired", org.springframework.http.HttpStatus.UNAUTHORIZED);
        jdbc.update("update refresh_token set revoked_at = now() where id = ?", rows.getFirst().get("tokenId"));
        UUID userId = (UUID) rows.getFirst().get("userId");
        audit.record("AUTH_REFRESH", userId, null, userId, Map.of());
        return tokenResponse(userId, (String) rows.getFirst().get("email"));
    }

    @PostMapping("/logout")
    @Transactional
    public void logout(@RequestBody Map<String, String> request) {
        String refreshToken = request.get("refreshToken");
        if (refreshToken != null && !refreshToken.isBlank()) {
            jdbc.update("update refresh_token set revoked_at = now() where token_hash = ? and revoked_at is null", sha256(refreshToken));
        }
    }

    @GetMapping("/me")
    public Map<String, Object> me(@RequestAttribute UUID userId) {
        return jdbc.queryForMap("select id, email, display_name, role, email_verified_at, created_at from app_user where id = ?", userId);
    }

    private Map<String, Object> tokenResponse(UUID userId, String email) {
        String access = jwt.issueAccessToken(userId, email);
        String refresh = UUID.randomUUID() + "." + UUID.randomUUID();
        String hash = sha256(refresh);
        jdbc.update("insert into refresh_token(user_id, token_hash, expires_at) values (?, ?, now() + (? * interval '1 day'))", userId, hash, refreshDays);
        Map<String, Object> user = jdbc.queryForMap("select id, email, display_name, role, email_verified_at, created_at from app_user where id = ?", userId);
        Map<String, Object> response = new LinkedHashMap<>();
        response.put("accessToken", access);
        response.put("refreshToken", refresh);
        response.put("userId", userId);
        response.put("email", user.get("email"));
        response.put("displayName", user.get("display_name"));
        response.put("role", user.get("role"));
        response.put("user", user);
        return response;
    }
    private String issueActionToken(UUID userId, String type, int hours) {
        String token = UUID.randomUUID() + "." + UUID.randomUUID();
        jdbc.update("update auth_action_token set consumed_at = now() where user_id = ? and token_type = ? and consumed_at is null", userId, type);
        jdbc.update("insert into auth_action_token(user_id, token_type, token_hash, expires_at) values (?, ?, ?, now() + (? * interval '1 hour'))", userId, type, sha256(token), hours);
        return token;
    }
    private UUID consumeActionToken(String rawToken, String type) {
        String hash = sha256(rawToken);
        var rows = jdbc.query("select id, user_id from auth_action_token where token_hash = ? and token_type = ? and consumed_at is null and expires_at > now() for update", (rs, row) -> Map.of("id", rs.getObject(1, UUID.class), "userId", rs.getObject(2, UUID.class)), hash, type);
        if (rows.isEmpty()) throw new ApiException("INVALID_ACTION_TOKEN", "Token is invalid or expired", org.springframework.http.HttpStatus.BAD_REQUEST);
        jdbc.update("update auth_action_token set consumed_at = now() where id = ?", rows.getFirst().get("id"));
        return (UUID) rows.getFirst().get("userId");
    }
    private String sha256(String value) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8))); } catch (Exception e) { throw new IllegalStateException(e); } }
}
