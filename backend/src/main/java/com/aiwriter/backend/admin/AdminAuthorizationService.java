package com.aiwriter.backend.admin;

import com.aiwriter.backend.common.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
public class AdminAuthorizationService {
    private final JdbcTemplate jdbc;

    public AdminAuthorizationService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void requireAdmin(UUID userId) {
        if (!isAdmin(userId)) throw ApiException.forbidden();
    }

    public void requirePermission(UUID userId, String permissionKey, String scopeKey) {
        if (!hasPermission(userId, permissionKey, scopeKey)) throw ApiException.forbidden();
    }

    public boolean hasPermission(UUID userId, String permissionKey, String scopeKey) {
        if (!isAdmin(userId)) return false;
        if (isRootAdmin(userId)) return true;
        Boolean allowed = jdbc.queryForObject("""
                select exists (
                    select 1
                      from admin_role_member m
                      join admin_role r on r.id = m.role_id and r.active
                      join admin_role_permission p on p.role_id = r.id
                     where m.user_id = ?
                       and p.permission_key = ?
                       and p.scope_key in ('*', ?)
                )
                """, Boolean.class, userId, permissionKey, scopeKey == null ? "*" : scopeKey);
        return Boolean.TRUE.equals(allowed);
    }

    public boolean hasMetric(UUID userId, String metricKey, String scopeKey) {
        if (!isAdmin(userId)) return false;
        if (isRootAdmin(userId)) return true;
        Boolean allowed = jdbc.queryForObject("""
                select exists (
                    select 1
                      from admin_role_member m
                      join admin_role r on r.id = m.role_id and r.active
                      join admin_role_metric p on p.role_id = r.id
                     where m.user_id = ?
                       and p.metric_key = ?
                       and p.scope_key in ('*', ?)
                )
                """, Boolean.class, userId, metricKey, scopeKey == null ? "*" : scopeKey);
        return Boolean.TRUE.equals(allowed);
    }

    public void requireMetric(UUID userId, String metricKey, String scopeKey) {
        requireAdmin(userId);
        if (isRootAdmin(userId)) return;
        if (!hasMetric(userId, metricKey, scopeKey)) throw ApiException.forbidden();
    }

    public boolean isAdmin(UUID userId) {
        return !jdbc.query("select 1 from app_user where id = ? and role = 'ADMIN'",
                (rs, row) -> rs.getInt(1), userId).isEmpty();
    }

    public boolean isRootAdmin(UUID userId) {
        if (!isAdmin(userId)) return false;
        return jdbc.query("select 1 from admin_role_member where user_id = ?",
                (rs, row) -> rs.getInt(1), userId).isEmpty();
    }

    public List<String> permissionKeys(UUID userId) {
        if (isRootAdmin(userId)) return List.of("*");
        return jdbc.query("""
                select distinct p.permission_key
                  from admin_role_member m
                  join admin_role r on r.id = m.role_id and r.active
                  join admin_role_permission p on p.role_id = r.id
                 where m.user_id = ?
                 order by p.permission_key
                """, (rs, row) -> rs.getString(1), userId);
    }
}
