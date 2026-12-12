package com.aiwriter.backend.common;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record ApiError(String code, String message, UUID requestId, Instant timestamp, Map<String, Object> details) {
}
