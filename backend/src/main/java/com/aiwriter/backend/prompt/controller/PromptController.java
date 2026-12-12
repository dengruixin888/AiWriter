package com.aiwriter.backend.prompt.controller;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.aiwriter.backend.prompt.service.PromptRegistryService;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/prompts")
public class PromptController {
    private final PromptRegistryService prompts;
    private final ProjectAuthorizationService authorization;

    public PromptController(PromptRegistryService prompts, ProjectAuthorizationService authorization) {
        this.prompts = prompts;
        this.authorization = authorization;
    }

    @GetMapping
    public List<PromptRegistryService.PromptSummary> list(@RequestAttribute UUID userId, @PathVariable UUID projectId) {
        authorization.requireView(userId, projectId);
        return prompts.listAvailablePrompts(projectId);
    }

    @GetMapping("/{promptKey}")
    public PromptRegistryService.LoadedPrompt load(@RequestAttribute UUID userId, @PathVariable UUID projectId,
                                                    @PathVariable String promptKey) {
        authorization.requireView(userId, projectId);
        return prompts.loadPrompt(projectId, promptKey);
    }
}
