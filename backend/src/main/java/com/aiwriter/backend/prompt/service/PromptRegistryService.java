package com.aiwriter.backend.prompt.service;

import java.util.List;
import java.util.UUID;

public interface PromptRegistryService {
    List<PromptSummary> listAvailablePrompts(UUID projectId);
    List<PromptSummary> listPublishedPrompts();
    PromptDirectoryPrompt buildDirectoryPrompt(UUID projectId);
    LoadedPrompt loadPrompt(UUID projectId, String promptKey);
    LoadedPrompt loadPublishedPrompt(String promptKey);

    record PromptSummary(String promptKey, String title, String description) { }
    record PromptDirectoryPrompt(String text) { }
    record LoadedPrompt(String promptKey, String title, int version, String content) { }
}
