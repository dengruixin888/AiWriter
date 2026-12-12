package com.aiwriter.backend.project.service;

import java.util.UUID;

public interface ProjectAuthorizationService {
    void requireView(UUID userId, UUID projectId);
    void requireEdit(UUID userId, UUID projectId);
    void requireOwner(UUID userId, UUID projectId);
}
