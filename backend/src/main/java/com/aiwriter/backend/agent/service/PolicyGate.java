package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
public class PolicyGate {
    private final ProjectAuthorizationService authorization;

    public PolicyGate(ProjectAuthorizationService authorization) { this.authorization = authorization; }

    public Decision check(UUID userId, UUID projectId, String tool, String path, boolean confirmed) {
        return check(userId, projectId, tool, path, null, confirmed);
    }

    public Decision check(UUID userId, UUID projectId, String tool, String path, List<String> paths, boolean confirmed) {
        String name = tool == null ? "" : tool.trim();
        if (name.isBlank()) return new Decision(false, "TOOL_REQUIRED", false, "tool is required");
        ToolRegistryService.Entry entry = ToolRegistryService.find(name);
        if (entry == null) return new Decision(false, "TOOL_NOT_ALLOWED", false, "Tool is not enabled for this Agent");
        if (entry.ownerOnly()) {
            authorization.requireOwner(userId, projectId);
        }
        if (entry.access().equals("VIEW")) {
            authorization.requireView(userId, projectId);
            if (name.equals("read_files") || name.equals("list_project_files")) {
                Decision pathDecision = validateReadPath(path);
                if (!pathDecision.allowed()) return pathDecision;
            }
            if (name.equals("read_files") && paths != null) {
                for (String item : paths) {
                    if (item == null || item.isBlank()) return new Decision(false, "PATH_OUTSIDE_PROJECT", false, "Path is outside the project");
                    Decision pathDecision = validateReadPath(item);
                    if (!pathDecision.allowed()) return pathDecision;
                }
            }
            return new Decision(true, "ALLOWED", false, "");
        }
        if (entry.access().equals("EDIT")) {
            authorization.requireEdit(userId, projectId);
            return validatePath(path, entry.requiresConfirmation(), confirmed);
        }
        if (entry.access().equals("MEMORY")) {
            authorization.requireEdit(userId, projectId);
            return new Decision(true, "PROPOSAL_ONLY", false, "Memory will be stored as a proposal until confirmed");
        }
        if (entry.access().equals("ORCHESTRATION")) {
            authorization.requireEdit(userId, projectId);
            return new Decision(true, "ALLOWED", false, "");
        }
        return new Decision(false, "TOOL_NOT_ALLOWED", false, "Tool is not enabled for this Agent");
    }

    private Decision validatePath(String path, boolean needsConfirmation, boolean confirmed) {
        if (path == null || path.isBlank() || path.length() > 512) return new Decision(false, "INVALID_PATH", needsConfirmation, "Path is invalid");
        String normalized = path.replace('\\', '/');
        if (normalized.startsWith("/") || normalized.contains(":") || List.of(normalized.split("/", -1)).stream().anyMatch(part -> part.equals("..") || part.equals(".") || part.isBlank())) return new Decision(false, "PATH_OUTSIDE_PROJECT", needsConfirmation, "Path is outside the project");
        if (needsConfirmation && !confirmed) return new Decision(false, "CONFIRMATION_REQUIRED", true, "This operation changes project files");
        return new Decision(true, "ALLOWED", false, "");
    }

    private Decision validateReadPath(String path) {
        if (path == null || path.isBlank()) return new Decision(true, "ALLOWED", false, "");
        String normalized = path.replace('\\', '/');
        if (normalized.length() > 512 || normalized.startsWith("/") || normalized.contains(":") || List.of(normalized.split("/", -1)).stream().anyMatch(part -> part.equals("..") || part.equals(".") || part.isBlank())) {
            return new Decision(false, "PATH_OUTSIDE_PROJECT", false, "Path is outside the project");
        }
        return new Decision(true, "ALLOWED", false, "");
    }

    public record Decision(boolean allowed, String code, boolean requiresConfirmation, String message) { }
}
