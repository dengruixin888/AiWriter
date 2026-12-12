package com.aiwriter.backend.prompt.controller;

import com.aiwriter.backend.prompt.service.PromptRegistryService;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.UUID;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PromptPlazaControllerTest {
    @Test
    void listsPublishedPromptsForTheUserPlaza() throws Exception {
        UUID userId = UUID.randomUUID();
        PromptRegistryService prompts = mock(PromptRegistryService.class);
        when(prompts.listPublishedPrompts()).thenReturn(List.of(
                new PromptRegistryService.PromptSummary("scene_review", "场景复盘", "检查场景目标与冲突。")));
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new PromptPlazaController(prompts)).build();

        mvc.perform(get("/api/v1/prompts").requestAttr("userId", userId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].promptKey").value("scene_review"))
                .andExpect(jsonPath("$[0].title").value("场景复盘"));

        verify(prompts).listPublishedPrompts();
    }

    @Test
    void loadsTheLatestPublishedPromptContent() throws Exception {
        UUID userId = UUID.randomUUID();
        PromptRegistryService prompts = mock(PromptRegistryService.class);
        when(prompts.loadPublishedPrompt("scene_review")).thenReturn(
                new PromptRegistryService.LoadedPrompt("scene_review", "场景复盘", 2, "逐场检查目标、阻力和转折。"));
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new PromptPlazaController(prompts)).build();

        mvc.perform(get("/api/v1/prompts/scene_review").requestAttr("userId", userId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(2))
                .andExpect(jsonPath("$.content").value("逐场检查目标、阻力和转折。"));

        verify(prompts).loadPublishedPrompt("scene_review");
    }
}
