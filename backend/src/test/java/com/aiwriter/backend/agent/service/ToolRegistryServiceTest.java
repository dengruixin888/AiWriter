package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class ToolRegistryServiceTest {
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final ToolRegistryService service = new ToolRegistryService(authorization);

    @Test
    void exposesStableAuditableToolContract() {
        UUID user = UUID.randomUUID(); UUID project = UUID.randomUUID();
        List<java.util.Map<String, Object>> entries = service.list(user, project);
        assertTrue(service.contains("patch_file_content"));
        assertEquals("EDIT", entries.stream().filter(item -> "patch_file_content".equals(item.get("name"))).findFirst().orElseThrow().get("access"));
        assertEquals(Boolean.TRUE, entries.stream().filter(item -> "patch_file_content".equals(item.get("name"))).findFirst().orElseThrow().get("requiresConfirmation"));
        verify(authorization).requireView(user, project);
    }
}
