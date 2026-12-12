package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class PolicyGateTest {
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final PolicyGate gate = new PolicyGate(authorization);
    private final UUID userId = UUID.randomUUID();
    private final UUID projectId = UUID.randomUUID();

    @Test
    void readsRequireViewRoleAndStayReadOnly() {
        var decision = gate.check(userId, projectId, "read_files", null, false);
        assertTrue(decision.allowed());
        verify(authorization).requireView(userId, projectId);
    }

    @Test
    void fileWritesRequireEditRoleAndExplicitConfirmation() {
        var decision = gate.check(userId, projectId, "patch_file_content", "正文/第一章.md", false);
        assertFalse(decision.allowed());
        assertTrue(decision.requiresConfirmation());
        assertEquals("CONFIRMATION_REQUIRED", decision.code());
        verify(authorization).requireEdit(userId, projectId);
        assertTrue(gate.check(userId, projectId, "patch_file_content", "正文/第一章.md", true).allowed());
    }

    @Test
    void rejectsPathTraversalAndUnknownTools() {
        assertEquals("PATH_OUTSIDE_PROJECT", gate.check(userId, projectId, "create_or_overwrite_file", "../outside.md", true).code());
        assertEquals("PATH_OUTSIDE_PROJECT", gate.check(userId, projectId, "read_files", "设定/../outside.md", false).code());
        assertEquals("TOOL_NOT_ALLOWED", gate.check(userId, projectId, "run_shell", "", false).code());
    }

    @Test
    void validatesEveryBatchReadPathAndKeepsLegacySinglePathRequests() {
        var validBatch = gate.check(userId, projectId, "read_files", null,
                List.of("设定/人物.md", "正文/第一章.md"), false);
        assertTrue(validBatch.allowed());

        var traversalBatch = gate.check(userId, projectId, "read_files", null,
                List.of("设定/人物.md", "设定/../outside.md"), false);
        assertFalse(traversalBatch.allowed());
        assertEquals("PATH_OUTSIDE_PROJECT", traversalBatch.code());

        var absoluteBatch = gate.check(userId, projectId, "read_files", null,
                List.of("设定/人物.md", "C:/outside.md"), false);
        assertFalse(absoluteBatch.allowed());
        assertEquals("PATH_OUTSIDE_PROJECT", absoluteBatch.code());

        assertTrue(gate.check(userId, projectId, "read_files", "设定/人物.md", false).allowed());
        assertTrue(gate.check(userId, projectId, "read_files", null, List.of(), false).allowed());
    }

    @Test
    void memoryToolsOnlyCreateProposalsAndRequireProjectEditAccess() {
        var decision = gate.check(userId, projectId, "propose_project_memory", null, false);
        assertTrue(decision.allowed());
        assertEquals("PROPOSAL_ONLY", decision.code());
        verify(authorization).requireEdit(userId, projectId);
    }

    @Test
    void orchestrationPermissionComesFromTheRegistryAndDeleteRemainsOwnerOnly() {
        assertTrue(gate.check(userId, projectId, "spawn_agent_children", null, false).allowed());
        verify(authorization).requireEdit(userId, projectId);
        var deletion = gate.check(userId, projectId, "delete_file", "草稿/旧章.md", false);
        assertFalse(deletion.allowed());
        assertTrue(deletion.requiresConfirmation());
        verify(authorization).requireOwner(userId, projectId);
    }
}
