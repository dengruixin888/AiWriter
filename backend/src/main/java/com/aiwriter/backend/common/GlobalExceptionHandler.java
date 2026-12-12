package com.aiwriter.backend.common;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.ServletRequestBindingException;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.beans.TypeMismatchException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@RestControllerAdvice
public class GlobalExceptionHandler {
    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);
    @ExceptionHandler(ApiException.class)
    ResponseEntity<ApiError> handleApi(ApiException exception, HttpServletRequest request) {
        return ResponseEntity.status(exception.status()).body(error(exception.code(), exception.getMessage(), request));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ApiError> handleValidation(MethodArgumentNotValidException exception, HttpServletRequest request) {
        String message = exception.getBindingResult().getFieldErrors().stream()
                .findFirst().map(e -> e.getField() + ": " + e.getDefaultMessage()).orElse("Invalid request");
        return ResponseEntity.badRequest().body(error("VALIDATION_FAILED", message, request));
    }

    @ExceptionHandler(ServletRequestBindingException.class)
    ResponseEntity<ApiError> handleBinding(ServletRequestBindingException exception, HttpServletRequest request) {
        return ResponseEntity.status(401).body(error("AUTH_REQUIRED", "Authentication required", request));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<ApiError> handleMissingResource(NoResourceFoundException exception, HttpServletRequest request) {
        return ResponseEntity.status(404).body(error("NOT_FOUND", "Resource not found", request));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MissingRequestHeaderException.class, MissingServletRequestPartException.class})
    ResponseEntity<ApiError> handleMalformedRequest(Exception exception, HttpServletRequest request) {
        return ResponseEntity.badRequest().body(error("MALFORMED_REQUEST", "Request body or required header is invalid", request));
    }

    @ExceptionHandler(TypeMismatchException.class)
    ResponseEntity<ApiError> handleTypeMismatch(TypeMismatchException exception, HttpServletRequest request) {
        String parameter = exception instanceof org.springframework.web.method.annotation.MethodArgumentTypeMismatchException mismatch
                ? mismatch.getName()
                : "request parameter";
        return ResponseEntity.badRequest().body(error("INVALID_PARAMETER", parameter + " must be a valid value", request));
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ApiError> handleDataIntegrity(DataIntegrityViolationException exception, HttpServletRequest request) {
        log.error("Data integrity violation on {} {}", request.getMethod(), request.getRequestURI(), exception);
        return ResponseEntity.status(409).body(error("DATA_CONFLICT", "The requested change conflicts with existing data", request));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiError> handleUnexpected(Exception exception, HttpServletRequest request) {
        log.error("Unhandled API error on {} {}", request.getMethod(), request.getRequestURI(), exception);
        return ResponseEntity.internalServerError().body(error("INTERNAL_ERROR", "Internal server error", request));
    }

    private ApiError error(String code, String message, HttpServletRequest request) {
        Object requestId = request.getAttribute("requestId");
        UUID id = requestId instanceof UUID value ? value : UUID.randomUUID();
        return new ApiError(code, message, id, Instant.now(), Map.of());
    }
}
