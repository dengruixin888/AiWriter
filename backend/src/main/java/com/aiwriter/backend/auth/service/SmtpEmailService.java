package com.aiwriter.backend.auth.service;

import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

/**
 * Production mail boundary. The first production cut keeps delivery behind this
 * interface so SMTP/provider credentials never enter authentication code.
 */
@Service
@Profile("prod")
public class SmtpEmailService implements EmailService {
    private final JavaMailSender sender;
    private final String from;

    public SmtpEmailService(JavaMailSender sender, @Value("${aiwriter.mail.from}") String from) {
        this.sender = sender;
        this.from = from;
    }

    @Override
    public void sendVerification(String email, String token) {
        send(email, "Verify your AiWriter email", "Use this one-time verification token in the AiWriter client: " + token);
    }

    @Override
    public void sendPasswordReset(String email, String token) {
        send(email, "Reset your AiWriter password", "Use this one-time password reset token in the AiWriter client: " + token);
    }

    private void send(String email, String subject, String body) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(email);
        message.setSubject(subject);
        message.setText(body);
        sender.send(message);
    }
}
