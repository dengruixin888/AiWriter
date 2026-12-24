package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Service
public class PolicyGate {
    private static final Set<String> FORBIDDEN_PATH_SEGMENTS = Set.of(
            ".", "..", ".git", ".env", ".env.prod", ".env.local",
            "node_modules", "target", "src-tauri", "windows", "system32"
    );
    private static final Set<String> SENSITIVE_EXTENSIONS = Set.of(
            ".exe", ".dll", ".bat", ".cmd", ".ps1", ".vbs", ".sh", ".bin", ".so"
    );
    private static final Set<String> RESERVED_DEVICE_NAMES = Set.of(
            "con", "prn", "aux", "nul",
            "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8", "com9",
            "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9"
    );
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
        Decision safety = checkPathSafety(path, needsConfirmation);
        if (!safety.allowed()) return safety;
        if (needsConfirmation && !confirmed) return new Decision(false, "CONFIRMATION_REQUIRED", true, "This operation changes project files");
        return new Decision(true, "ALLOWED", false, "");
    }

    private Decision validateReadPath(String path) {
        if (path == null || path.isBlank()) return new Decision(true, "ALLOWED", false, "");
        if (path.length() > 512) return new Decision(false, "PATH_OUTSIDE_PROJECT", false, "Path is outside the project");
        return checkPathSafety(path, false);
    }

    private Decision checkPathSafety(String path, boolean needsConfirmation) {
        for (int i = 0; i < path.length(); i++) {
            char ch = path.charAt(i);
            if (ch < 0x20 || ch == 0x7f) {
                return new Decision(false, "INVALID_PATH", needsConfirmation, "Path contains control characters");
            }
        }
        String normalized = path.replace('\\', '/');
        if (normalized.startsWith("/") || normalized.contains(":")) {
            return new Decision(false, "PATH_OUTSIDE_PROJECT", needsConfirmation, "Path is outside the project");
        }
        for (String part : normalized.split("/", -1)) {
            if (part.isBlank() || part.endsWith(".") || part.endsWith(" ")) {
                return new Decision(false, "PATH_OUTSIDE_PROJECT", needsConfirmation, "Path segment is invalid");
            }
            String lower = part.trim().toLowerCase(Locale.ROOT);
            if (FORBIDDEN_PATH_SEGMENTS.contains(lower)) {
                return new Decision(false, "FORBIDDEN_PATH_SEGMENT", needsConfirmation, "Access to restricted path segment is forbidden");
            }
            int dot = lower.indexOf('.');
            String baseName = dot >= 0 ? lower.substring(0, dot) : lower;
            if (RESERVED_DEVICE_NAMES.contains(baseName)) {
                return new Decision(false, "RESERVED_DEVICE_NAME", needsConfirmation, "Reserved device name is forbidden");
            }
        }
        String lowerPath = normalized.toLowerCase(Locale.ROOT);
        for (String ext : SENSITIVE_EXTENSIONS) {
            if (lowerPath.endsWith(ext)) {
                return new Decision(false, "RESTRICTED_FILE_TYPE", needsConfirmation, "Restricted executable file type is forbidden");
            }
        }
        return new Decision(true, "ALLOWED", false, "");
    }

    public record Decision(boolean allowed, String code, boolean requiresConfirmation, String message) { }
}
