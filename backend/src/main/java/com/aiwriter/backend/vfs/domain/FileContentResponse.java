package com.aiwriter.backend.vfs.domain;

import java.util.UUID;

public record FileContentResponse(UUID id, String path, String content, long revision, String summary, int wordCount) { }
