package com.aiwriter.backend.prompt.controller;

import com.aiwriter.backend.prompt.service.PromptRegistryService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/prompts")
public class PromptPlazaController {
    private final PromptRegistryService prompts;

    public PromptPlazaController(PromptRegistryService prompts) {
        this.prompts = prompts;
    }

    @GetMapping
    public List<PromptRegistryService.PromptSummary> list(@RequestAttribute(required = false) UUID userId) {
        return prompts.listPublishedPrompts();
    }

    @GetMapping("/{promptKey}")
    public PromptRegistryService.LoadedPrompt load(@RequestAttribute(required = false) UUID userId, @PathVariable String promptKey) {
        return prompts.loadPublishedPrompt(promptKey);
    }
}
