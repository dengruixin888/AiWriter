package com.aiwriter.backend.skill.controller;

import com.aiwriter.backend.common.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.security.MessageDigest;
import java.util.HexFormat;

@RestController
@RequestMapping("/api/v1/skill-plaza")
public class SkillPlazaController {
    private final JdbcTemplate jdbc;

    public SkillPlazaController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/home")
    public Map<String, Object> home(@RequestAttribute(required = false) UUID userId) {
        List<Map<String, Object>> items = cards(userId, "", "");
        List<Map<String, Object>> hot = items.stream()
                .sorted(Comparator.comparingLong((Map<String, Object> item) -> number(item.get("downloads"))).reversed())
                .limit(6).toList();
        List<Map<String, Object>> fresh = items.stream().limit(6).toList();
        List<Map<String, Object>> featured = items.stream().limit(3).map(item -> {
            Map<String, Object> copy = new LinkedHashMap<>(item);
            copy.put("quote", "AiWriter 已发布技能");
            return copy;
        }).toList();
        return Map.of("featured", featured, "hot", hot, "fresh", fresh);
    }

    @GetMapping
    public Map<String, Object> list(@RequestAttribute(required = false) UUID userId,
                                   @RequestParam(defaultValue = "hot") String sort,
                                   @RequestParam(defaultValue = "") String query,
                                   @RequestParam(defaultValue = "") String target,
                                   @RequestParam(defaultValue = "1") int page,
                                   @RequestParam(defaultValue = "12") int size) {
        List<Map<String, Object>> items = cards(userId, query.trim(), target.trim());
        Comparator<Map<String, Object>> order = switch (sort.toLowerCase(Locale.ROOT)) {
            case "new" -> Comparator.comparingLong((Map<String, Object> item) -> number(item.get("createdAt"))).reversed();
            case "downloads", "hot" -> Comparator.comparingLong((Map<String, Object> item) -> number(item.get("downloads"))).reversed();
            case "top" -> Comparator.comparingDouble((Map<String, Object> item) -> decimal(item.get("ratingAvg"))).reversed();
            default -> throw ApiException.badRequest("INVALID_SKILL_PLAZA_SORT", "Skill plaza sort is invalid");
        };
        items = items.stream().sorted(order.thenComparing(item -> String.valueOf(item.get("name")), String.CASE_INSENSITIVE_ORDER)).toList();
        int safeSize = Math.max(1, Math.min(50, size));
        int safePage = Math.max(1, page);
        int from = Math.min(items.size(), (safePage - 1) * safeSize);
        int to = Math.min(items.size(), from + safeSize);
        return Map.of("total", items.size(), "items", items.subList(from, to));
    }

    @GetMapping("/{skillId}")
    public Map<String, Object> detail(@RequestAttribute(required = false) UUID userId, @PathVariable UUID skillId) {
        return jdbc.query("""
                select d.id, d.skill_name, d.title, d.description, d.plaza_download_count,
                       extract(epoch from d.created_at) * 1000 as created_ms,
                       extract(epoch from d.updated_at) * 1000 as updated_ms,
                       coalesce(v.version, 0) as version, coalesce(v.instructions, '') as instructions
                  from skill_definition d
                  left join lateral (select version, instructions from skill_version where skill_id = d.id order by version desc limit 1) v on true
                 where d.id = ? and d.builtin = false and d.enabled = true and d.archived_at is null
                """, (rs, row) -> {
            Map<String, Object> item = card(rs.getObject("id", UUID.class), rs.getString("title"),
                    rs.getString("description"), rs.getInt("version"), rs.getLong("created_ms"),
                    rs.getLong("updated_ms"), rs.getLong("plaza_download_count"));
            item.put("promptTemplate", rs.getString("instructions"));
            item.put("ratingCount", 0);
            item.put("ratingAvg", 0.0);
            item.put("distribution", List.of(0, 0, 0, 0, 0));
            item.put("contentSha256", sha256(rs.getString("instructions")));
            return item;
        }, skillId).stream().findFirst().orElseThrow(() -> ApiException.notFound("Skill is not published"));
    }

    @org.springframework.web.bind.annotation.PostMapping("/{skillId}/install-intent")
    public Map<String, Object> installIntent(@RequestAttribute UUID userId, @PathVariable UUID skillId) {
        Map<String, Object> item = detail(userId, skillId);
        return Map.of("token", UUID.randomUUID().toString(), "expiresAt", System.currentTimeMillis() + 300_000L,
                "skillId", item.get("id"), "skillVersion", item.get("version"),
                "contentSha256", item.get("contentSha256"), "bundleSha256", "", "periodKey", "");
    }

    @org.springframework.web.bind.annotation.PostMapping("/install-complete")
    public Map<String, Object> installComplete(@RequestAttribute UUID userId, @org.springframework.web.bind.annotation.RequestBody Map<String, String> request) {
        return Map.of("counted", true, "eligible", true, "reason", "", "effectiveHeat", 0);
    }

    @GetMapping("/{skillId}/comments")
    public Map<String, Object> comments(@RequestAttribute(required = false) UUID userId, @PathVariable UUID skillId,
                                       @RequestParam(defaultValue = "1") int page,
                                       @RequestParam(defaultValue = "20") int size,
                                       @RequestParam(defaultValue = "new") String sort) {
        detail(userId, skillId);
        return Map.of("total", 0, "items", List.of());
    }

    private List<Map<String, Object>> cards(UUID userId, String query, String target) {
        String pattern = "%" + query.toLowerCase(Locale.ROOT) + "%";
        return jdbc.query("""
                select d.id, d.title, d.description, d.plaza_download_count,
                       extract(epoch from d.created_at) * 1000 as created_ms,
                       extract(epoch from d.updated_at) * 1000 as updated_ms,
                       coalesce(v.version, 0) as version,
                       exists(select 1 from user_skill_install i where i.user_id = ? and i.skill_id = d.id) as installed
                  from skill_definition d
                  left join lateral (select version from skill_version where skill_id = d.id order by version desc limit 1) v on true
                 where d.builtin = false and d.enabled = true and d.archived_at is null
                   and (? = '' or ? in ('all', 'chat'))
                   and (? = '%%' or lower(d.title) like ? or lower(d.description) like ? or lower(d.skill_name) like ?)
                 order by d.updated_at desc, d.title
                """, (rs, row) -> {
            Map<String, Object> item = card(rs.getObject("id", UUID.class), rs.getString("title"),
                    rs.getString("description"), rs.getInt("version"), rs.getLong("created_ms"),
                    rs.getLong("updated_ms"), rs.getLong("plaza_download_count"));
            item.put("installed", rs.getBoolean("installed"));
            return item;
        }, userId, target, target, pattern, pattern, pattern, pattern);
    }

    private Map<String, Object> card(UUID id, String name, String description, int version,
                                     long createdAt, long updatedAt, long downloads) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", id.toString());
        item.put("name", name);
        item.put("description", description);
        item.put("usageMode", "standalone");
        item.put("targets", List.of("chat"));
        item.put("author", "AiWriter 官方");
        item.put("version", version);
        item.put("updatedAt", updatedAt);
        item.put("createdAt", createdAt);
        item.put("downloads", downloads);
        item.put("hot7d", downloads);
        item.put("ratingCount", 0);
        item.put("ratingAvg", 0.0);
        item.put("commentCount", 0);
        item.put("effectiveHeat", downloads);
        item.put("platform", "aiwriter");
        item.put("compat", "aiwriter");
        item.put("quote", "");
        return item;
    }

    private long number(Object value) {
        return value instanceof Number number ? number.longValue() : 0;
    }

    private double decimal(Object value) {
        return value instanceof Number number ? number.doubleValue() : 0;
    }

    private String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(String.valueOf(value).getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        } catch (Exception error) {
            throw new IllegalStateException("Skill digest failed", error);
        }
    }
}
