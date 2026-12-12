package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class WorldGraphService {
    private static final Pattern ENTITY_LINE = Pattern.compile("^\\s*(?:[-*]\\s*)?实体\\s*[:：]\\s*([^|｜]+)[|｜]\\s*([^|｜]+)(?:[|｜](.*))?$", Pattern.CASE_INSENSITIVE);
    private static final Pattern ENTITY_HEADING = Pattern.compile("^\\s{0,3}#{1,6}\\s*(人物|角色|地点|阵营|物品|能力|事件)\\s*[:：-]\\s*(.+?)\\s*$");
    private static final Pattern FACT_LINE = Pattern.compile("^\\s*(?:[-*]\\s*)?(事实|关系|时间线)\\s*[:：]\\s*(.*?)\\s*$");
    private static final List<String> STATUSES = List.of("PROPOSED", "CONFIRMED", "REJECTED", "STALE");

    private final JdbcTemplate jdbc;
    private final ProjectAuthorizationService authorization;

    public WorldGraphService(JdbcTemplate jdbc, ProjectAuthorizationService authorization) {
        this.jdbc = jdbc;
        this.authorization = authorization;
    }

    @Transactional
    public Map<String, Integer> indexDocument(UUID projectId, String path, long revision, String content) {
        String[] lines = (content == null ? "" : content).split("\\R", -1);
        String sourceHash = sha256(content == null ? "" : content);
        jdbc.update("update world_entity set status = 'STALE', updated_at = now() where project_id = ? and source_path = ? and source_revision = ? and source_hash <> ?", projectId, path, revision, sourceHash);
        jdbc.update("update world_fact set status = 'STALE', updated_at = now() where project_id = ? and source_path = ? and source_revision = ? and source_hash <> ?", projectId, path, revision, sourceHash);
        int entities = 0;
        int facts = 0;
        for (int index = 0; index < lines.length; index++) {
            String line = lines[index].trim();
            if (line.isEmpty()) continue;
            Matcher explicitEntity = ENTITY_LINE.matcher(line);
            Matcher headingEntity = ENTITY_HEADING.matcher(line);
            if (explicitEntity.matches()) {
                String name = clean(explicitEntity.group(2), 240);
                if (!name.isBlank()) {
                    jdbc.update("insert into world_entity(project_id, entity_type, canonical_name, description, source_path, source_revision, source_hash, source_line) values (?, ?, ?, ?, ?, ?, ?, ?) on conflict (project_id, source_path, source_revision, canonical_name) do update set status = case when world_entity.source_hash is distinct from excluded.source_hash or world_entity.entity_type is distinct from excluded.entity_type or world_entity.description is distinct from excluded.description then 'PROPOSED' else world_entity.status end, entity_type = excluded.entity_type, description = excluded.description, source_hash = excluded.source_hash, source_line = excluded.source_line, updated_at = now()",
                            projectId, entityType(explicitEntity.group(1)), name, clean(explicitEntity.group(3), 4000), path, revision, sourceHash, index + 1);
                    entities++;
                }
            } else if (headingEntity.matches()) {
                String name = clean(headingEntity.group(2).replaceAll("\\s+#+$", ""), 240);
                if (!name.isBlank()) {
                    jdbc.update("insert into world_entity(project_id, entity_type, canonical_name, source_path, source_revision, source_hash, source_line) values (?, ?, ?, ?, ?, ?, ?) on conflict (project_id, source_path, source_revision, canonical_name) do update set status = case when world_entity.source_hash is distinct from excluded.source_hash or world_entity.entity_type is distinct from excluded.entity_type then 'PROPOSED' else world_entity.status end, entity_type = excluded.entity_type, source_hash = excluded.source_hash, source_line = excluded.source_line, updated_at = now()",
                            projectId, entityType(headingEntity.group(1)), name, path, revision, sourceHash, index + 1);
                    entities++;
                }
            }

            Matcher factLine = FACT_LINE.matcher(line);
            if (!factLine.matches()) continue;
            String[] values = factLine.group(2).split("[|｜]", -1);
            String type = factType(factLine.group(1));
            String temporalScope = null;
            String subject;
            String predicate;
            String object;
            if (type.equals("TIMELINE") && values.length == 4) {
                temporalScope = clean(values[0], 240);
                subject = clean(values[1], 240);
                predicate = clean(values[2], 240);
                object = clean(values[3], 2000);
            } else if (values.length == 3) {
                subject = clean(values[0], 240);
                predicate = clean(values[1], 240);
                object = clean(values[2], 2000);
            } else continue;
            if (subject.isBlank() || predicate.isBlank() || object.isBlank() || (type.equals("TIMELINE") && (temporalScope == null || temporalScope.isBlank()))) continue;
            jdbc.update("insert into world_fact(project_id, fact_type, subject_name, predicate, object_value, temporal_scope, evidence, source_path, source_revision, source_hash, source_line) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) on conflict (project_id, source_path, source_revision, source_line) do update set status = case when world_fact.source_hash is distinct from excluded.source_hash or world_fact.fact_type is distinct from excluded.fact_type or world_fact.subject_name is distinct from excluded.subject_name or world_fact.predicate is distinct from excluded.predicate or world_fact.object_value is distinct from excluded.object_value or world_fact.temporal_scope is distinct from excluded.temporal_scope then 'PROPOSED' else world_fact.status end, fact_type = excluded.fact_type, subject_name = excluded.subject_name, predicate = excluded.predicate, object_value = excluded.object_value, temporal_scope = excluded.temporal_scope, evidence = excluded.evidence, source_hash = excluded.source_hash, updated_at = now()",
                    projectId, type, subject, predicate, object, temporalScope, line, path, revision, sourceHash, index + 1);
            facts++;
        }
        return Map.of("entities", entities, "facts", facts);
    }

    public Map<String, Object> list(UUID userId, UUID projectId, String requestedStatus, String query, int limit) {
        authorization.requireView(userId, projectId);
        String status = requestedStatus == null || requestedStatus.isBlank() ? "PROPOSED" : requestedStatus.trim().toUpperCase(Locale.ROOT);
        if (!status.equals("ALL") && !STATUSES.contains(status)) throw ApiException.badRequest("INVALID_GRAPH_STATUS", "Graph status is invalid");
        String normalized = query == null ? "" : query.trim();
        if (normalized.length() > 500) throw ApiException.badRequest("WORLD_QUERY_TOO_LARGE", "Graph query is too large");
        int bounded = Math.max(1, Math.min(100, limit));
        List<Map<String, Object>> entities = jdbc.queryForList("select id, entity_type, canonical_name, description, status, confidence, source_path, source_revision, source_line, updated_at from world_entity where project_id = ? and (? = 'ALL' or status = ?) and (? = '' or to_tsvector('simple', canonical_name || ' ' || description) @@ plainto_tsquery('simple', ?::text) or position(lower(?) in lower(canonical_name)) > 0) order by updated_at desc, canonical_name limit ?", projectId, status, status, normalized, normalized, normalized.toLowerCase(Locale.ROOT), bounded);
        List<Map<String, Object>> facts = jdbc.queryForList("select id, fact_type, subject_name, predicate, object_value, temporal_scope, evidence, status, confidence, source_path, source_revision, source_line, updated_at from world_fact where project_id = ? and (? = 'ALL' or status = ?) and (? = '' or to_tsvector('simple', subject_name || ' ' || predicate || ' ' || object_value || ' ' || coalesce(temporal_scope, '') || ' ' || evidence) @@ plainto_tsquery('simple', ?::text) or position(lower(?) in lower(subject_name || ' ' || predicate || ' ' || object_value || ' ' || coalesce(temporal_scope, ''))) > 0) order by updated_at desc, source_path, source_line limit ?", projectId, status, status, normalized, normalized, normalized.toLowerCase(Locale.ROOT), bounded);
        return Map.of("entities", entities, "facts", facts, "timelineConflicts", timelineConflicts(projectId));
    }

    public List<Map<String, Object>> searchConfirmed(UUID projectId, String query, int limit) {
        String normalized = query == null ? "" : query.trim();
        if (normalized.isBlank()) return List.of();
        String like = "%" + escapeLike(normalized.toLowerCase(Locale.ROOT)) + "%";
        int bounded = Math.max(1, Math.min(50, limit));
        List<Map<String, Object>> results = new ArrayList<>(jdbc.queryForList("select e.id, 'GRAPH_ENTITY' as kind, e.entity_type as fact_type, e.canonical_name as subject_name, '描述' as predicate, e.description as object_value, null as temporal_scope, e.description as evidence, e.status, e.confidence, e.source_path as path, e.source_revision as revision, e.source_line from world_entity e join world_document d on d.project_id = e.project_id and d.path = e.source_path and d.revision = e.source_revision and d.content_hash = e.source_hash where e.project_id = ? and e.status = 'CONFIRMED' and d.revision = (select max(latest.revision) from world_document latest where latest.project_id = d.project_id and latest.path = d.path) and (lower(e.canonical_name) like ? escape '\\' or lower(e.description) like ? escape '\\' or to_tsvector('simple', e.canonical_name || ' ' || e.description) @@ plainto_tsquery('simple', ?::text)) order by e.confidence desc, e.source_path, e.source_line limit ?", projectId, like, like, normalized, bounded));
        results.addAll(jdbc.queryForList("select f.id, 'GRAPH_FACT' as kind, f.fact_type, f.subject_name, f.predicate, f.object_value, f.temporal_scope, f.evidence, f.status, f.confidence, f.source_path as path, f.source_revision as revision, f.source_line from world_fact f join world_document d on d.project_id = f.project_id and d.path = f.source_path and d.revision = f.source_revision and d.content_hash = f.source_hash where f.project_id = ? and f.status = 'CONFIRMED' and d.revision = (select max(latest.revision) from world_document latest where latest.project_id = d.project_id and latest.path = d.path) and (lower(f.subject_name) like ? escape '\\' or lower(f.predicate) like ? escape '\\' or lower(f.object_value) like ? escape '\\' or lower(coalesce(f.temporal_scope, '')) like ? escape '\\' or to_tsvector('simple', f.subject_name || ' ' || f.predicate || ' ' || f.object_value || ' ' || coalesce(f.temporal_scope, '') || ' ' || f.evidence) @@ plainto_tsquery('simple', ?::text)) order by f.confidence desc, f.source_path, f.source_line limit ?", projectId, like, like, like, like, normalized, bounded));
        List<Map<String, Object>> ranked = results.stream().sorted((left, right) -> Double.compare(number(right.get("confidence")), number(left.get("confidence")))).limit(bounded).toList();
        return addTimelineConflictMarkers(projectId, ranked);
    }

    private List<Map<String, Object>> timelineConflicts(UUID projectId) {
        List<Map<String, Object>> current = jdbc.queryForList("select f.id, f.fact_type, f.subject_name, f.predicate, f.object_value, f.temporal_scope, f.status, f.source_path from world_fact f join world_document d on d.project_id = f.project_id and d.path = f.source_path and d.revision = f.source_revision and d.content_hash = f.source_hash where f.project_id = ? and f.fact_type = 'TIMELINE' and f.status = 'CONFIRMED' and d.revision = (select max(latest.revision) from world_document latest where latest.project_id = d.project_id and latest.path = d.path) order by f.subject_name, f.predicate, f.temporal_scope limit 1000", projectId);
        return TimelineConflictDetector.detect(current).stream().limit(100).toList();
    }

    private List<Map<String, Object>> addTimelineConflictMarkers(UUID projectId, List<Map<String, Object>> results) {
        List<Map<String, Object>> conflicts = timelineConflicts(projectId);
        List<Map<String, Object>> enriched = new ArrayList<>(results.size());
        for (Map<String, Object> result : results) {
            Map<String, Object> item = new java.util.LinkedHashMap<>(result);
            Object id = result.get("id");
            List<?> conflictingIds = conflicts.stream()
                    .filter(conflict -> "TIMELINE".equals(result.get("fact_type")))
                    .filter(conflict -> ((List<?>) conflict.get("factIds")).contains(id))
                    .flatMap(conflict -> ((List<?>) conflict.get("factIds")).stream())
                    .filter(other -> !other.equals(id))
                    .distinct()
                    .toList();
            item.put("timelineConflict", !conflictingIds.isEmpty());
            if (!conflictingIds.isEmpty()) item.put("conflictingFactIds", conflictingIds);
            enriched.add(item);
        }
        return List.copyOf(enriched);
    }

    @Transactional
    public Map<String, Object> updateStatus(UUID userId, UUID projectId, String kind, UUID itemId, String requestedStatus) {
        authorization.requireEdit(userId, projectId);
        String status = requestedStatus == null ? "" : requestedStatus.trim().toUpperCase(Locale.ROOT);
        if (!List.of("CONFIRMED", "REJECTED", "STALE").contains(status)) throw ApiException.badRequest("INVALID_GRAPH_STATUS", "Graph status is invalid");
        String table = "ENTITY".equals(kind) ? "world_entity" : "FACT".equals(kind) ? "world_fact" : null;
        if (table == null) throw ApiException.badRequest("INVALID_GRAPH_KIND", "Graph item kind is invalid");
        int updated = jdbc.update("update " + table + " set status = ?, updated_at = now() where id = ? and project_id = ?", status, itemId, projectId);
        if (updated == 0) throw ApiException.notFound("World graph item not found");
        return Map.of("id", itemId, "kind", kind, "status", status);
    }

    private String entityType(String value) {
        return switch (value.trim().toUpperCase(Locale.ROOT)) {
            case "人物", "角色", "CHARACTER" -> "CHARACTER";
            case "地点", "LOCATION" -> "LOCATION";
            case "阵营", "FACTION" -> "FACTION";
            case "物品", "ITEM" -> "ITEM";
            case "能力", "ABILITY" -> "ABILITY";
            case "事件", "EVENT" -> "EVENT";
            default -> "OTHER";
        };
    }
    private String factType(String value) { return switch (value.trim()) { case "关系" -> "RELATIONSHIP"; case "时间线" -> "TIMELINE"; default -> "FACT"; }; }
    private String clean(String value, int max) { return value == null ? "" : value.trim().replaceAll("\\s+", " ").substring(0, Math.min(value.trim().replaceAll("\\s+", " ").length(), max)); }
    private String escapeLike(String value) { return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_"); }
    private double number(Object value) { return value instanceof Number number ? number.doubleValue() : 0; }
    private String sha256(String value) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); } catch (Exception e) { throw new IllegalStateException(e); } }
}
