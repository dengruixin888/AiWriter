package com.aiwriter.backend.skill.controller;

import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.skill.service.SkillRegistryService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.UUID;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class UserSkillControllerTest {
    @Test
    void installedUserCanReadUnicodeSkillReferenceByRelativePath() throws Exception {
        UUID userId = UUID.randomUUID();
        String relativePath = "references/写前必读清单.md";
        SkillRegistryService skills = mock(SkillRegistryService.class);
        SkillRegistryService.LoadedSkillAsset asset = new SkillRegistryService.LoadedSkillAsset(
                "web_novel_method", relativePath, "text/plain", 21, "asset-sha", true,
                "先核对前后章衔接。");
        when(skills.loadUserSkillAsset(userId, "web_novel_method", relativePath)).thenReturn(asset);
        MockMvc mvc = MockMvcBuilders.standaloneSetup(new UserSkillController(
                mock(JdbcTemplate.class), mock(AuditService.class), skills)).build();

        mvc.perform(get("/api/v1/skills/web_novel_method/assets/content")
                        .requestAttr("userId", userId)
                        .param("path", relativePath))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.relativePath").value(relativePath))
                .andExpect(jsonPath("$.isText").value(true))
                .andExpect(jsonPath("$.content").value("先核对前后章衔接。"));

        verify(skills).loadUserSkillAsset(userId, "web_novel_method", relativePath);
    }
}
