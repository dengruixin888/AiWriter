package com.aiwriter.backend.common;

import org.junit.jupiter.api.Test;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.mock.web.MockHttpServletRequest;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;

class GlobalExceptionHandlerTest {
    @Test
    void invalidPathIdentifierIsReportedAsBadRequest() {
        var handler = new GlobalExceptionHandler();
        var exception = new MethodArgumentTypeMismatchException(
                "undefined", UUID.class, "projectId", null, new IllegalArgumentException("Invalid UUID"));

        var response = handler.handleTypeMismatch(exception, new MockHttpServletRequest());

        assertEquals(400, response.getStatusCode().value());
        assertEquals("INVALID_PARAMETER", response.getBody().code());
        assertEquals("projectId must be a valid value", response.getBody().message());
    }
}
