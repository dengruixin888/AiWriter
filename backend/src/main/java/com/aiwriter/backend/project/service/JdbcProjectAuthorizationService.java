package com.aiwriter.backend.project.service;

import com.aiwriter.backend.common.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.UUID;

@Service
public class JdbcProjectAuthorizationService implements ProjectAuthorizationService {
    private final JdbcTemplate jdbc;

    public JdbcProjectAuthorizationService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @Override public void requireView(UUID userId, UUID projectId) { requireRole(userId, projectId, "VIEWER"); }
    @Override public void requireEdit(UUID userId, UUID projectId) { requireRole(userId, projectId, "EDITOR"); }
    @Override public void requireOwner(UUID userId, UUID projectId) { requireRole(userId, projectId, "OWNER"); }

    private void requireRole(UUID userId, UUID projectId, String minimum) {
        var roles = jdbc.query("select m.role from novel_project_member m join novel_project p on p.id = m.project_id and p.deleted_at is null where m.project_id = ? and m.user_id = ?",
                (rs, row) -> rs.getString(1), projectId, userId);
        if (roles.isEmpty()) throw ApiException.forbidden();
        String role = roles.getFirst();
        boolean allowed = switch (minimum) {
            case "VIEWER" -> true;
            case "EDITOR" -> role.equals("EDITOR") || role.equals("OWNER");
            case "OWNER" -> role.equals("OWNER");
            default -> false;
        };
        if (!allowed) throw ApiException.forbidden();
    }
}
