package com.aiwriter.backend.vfs.domain;

import java.util.UUID;

public record FileMutationResult(Long changeId, UUID fileId, String path, long revision,
                                 String operation, UUID historyId, String diffSummary) { }
