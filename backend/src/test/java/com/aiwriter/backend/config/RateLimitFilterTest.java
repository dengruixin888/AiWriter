package com.aiwriter.backend.config;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockFilterChain;

import static org.junit.jupiter.api.Assertions.assertEquals;

class RateLimitFilterTest {
    @Test
    void localFallbackReturns429AfterConfiguredWindowBudget() throws Exception {
        RateLimitFilter filter = new RateLimitFilter(2);
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/v1/test");
        request.setRemoteAddr("127.0.0.1");
        for (int i = 0; i < 2; i++) filter.doFilter(request, new MockHttpServletResponse(), new MockFilterChain());
        MockHttpServletResponse blocked = new MockHttpServletResponse();
        filter.doFilter(request, blocked, new MockFilterChain());
        assertEquals(429, blocked.getStatus());
    }
}
