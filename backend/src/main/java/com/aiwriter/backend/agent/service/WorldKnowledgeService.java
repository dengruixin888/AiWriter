package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import org.springframework.transaction.annotation.Transactional;
import java.util.UUID;

@Service
public class WorldKnowledgeService {
    private final JdbcTemplate jdbc;
    private final ProjectAuthorizationService authorization;
    private final AuditService audit;
    private final WorldGraphService graph;

    public WorldKnowledgeService(JdbcTemplate jdbc, ProjectAuthorizationService authorization, AuditService audit, WorldGraphService graph) { this.jdbc = jdbc; this.authorization = authorization; this.audit = audit; this.graph = graph; }

    @Transactional
    public Map<String, Object> index(UUID userId, UUID projectId, IndexRequest request) {
        authorization.requireEdit(userId, projectId);
        String path = normalizePath(request.path());
        String content = request.content() == null ? "" : request.content();
        if (content.length() > 2_000_000) throw ApiException.badRequest("WORLD_DOCUMENT_TOO_LARGE", "World document is too large");
        long revision = request.revision() == null ? 1 : Math.max(1, request.revision());
        String hash = sha256(content);
        Map<String, Object> result = indexContent(projectId, path, revision, content, hash);
        graph.indexDocument(projectId, path, revision, content);
        audit.record("AGENT_WORLD_INDEX", userId, projectId, (UUID) result.get("id"), Map.of("path", path, "revision", revision, "chunkCount", result.get("chunkCount")));
        return result;
    }

    @Transactional
    public Map<String, Object> reindex(UUID userId, UUID projectId) {
        // Reindexing writes derived documents/chunks, so a viewer must not be
        // able to mutate the project's server-side knowledge index.
        authorization.requireEdit(userId, projectId);
        String settingPaths = "(f.path = '世界观.md' or f.path = '设定.md' or f.path like '世界观/%' or f.path like '世界观资料/%' or f.path like '设定/%' or f.path like '设定资料/%' or f.path like '人物设定/%' or f.path like '人物/%' or f.path like '角色/%' or f.path like '大事记/%' or f.path like '章节摘要/%')";
        List<Map<String, Object>> sources = jdbc.queryForList("select f.path, f.revision, f.content from novel_file_node f where f.project_id = ? and f.deleted_at is null and f.node_type = 'FILE' and " + settingPaths + " and length(coalesce(f.content, '')) <= 2000000 order by f.updated_at desc, f.path limit 25", projectId);
        jdbc.update("delete from world_document d where d.project_id = ? and (d.path = '世界观.md' or d.path = '设定.md' or d.path like '世界观/%' or d.path like '世界观资料/%' or d.path like '设定/%' or d.path like '设定资料/%' or d.path like '人物设定/%' or d.path like '人物/%' or d.path like '角色/%' or d.path like '大事记/%' or d.path like '章节摘要/%') and not exists (select 1 from novel_file_node f where f.project_id = d.project_id and f.path = d.path and f.deleted_at is null and f.node_type = 'FILE')", projectId);
        int changed = 0;
        int indexedChars = 0;
        for (Map<String, Object> source : sources) {
            String path = String.valueOf(source.get("path"));
            long revision = ((Number) source.get("revision")).longValue();
            String content = String.valueOf(source.getOrDefault("content", ""));
            if (indexedChars + content.length() > 8_000_000) break;
            String hash = sha256(content);
            Boolean current = jdbc.queryForObject("select exists(select 1 from world_document where project_id = ? and path = ? and revision = ? and content_hash = ?)", Boolean.class, projectId, path, revision, hash);
            if (!Boolean.TRUE.equals(current)) {
                indexContent(projectId, path, revision, content, hash);
                changed++;
                indexedChars += content.length();
            }
            graph.indexDocument(projectId, path, revision, content);
        }
        if (changed > 0) audit.record("AGENT_WORLD_REINDEX", userId, projectId, null, Map.of("indexed", sources.size(), "updated", changed));
        return Map.of("indexed", sources.size(), "updated", changed);
    }

    private Map<String, Object> indexContent(UUID projectId, String path, long revision, String content, String hash) {
        UUID documentId = jdbc.query("select id from world_document where project_id = ? and path = ? and revision = ?", (rs, row) -> rs.getObject(1, UUID.class), projectId, path, revision).stream().findFirst().orElse(null);
        if (documentId == null) {
            documentId = UUID.randomUUID();
            jdbc.update("insert into world_document(id, project_id, path, revision, title, content_hash, content) values (?, ?, ?, ?, ?, ?, ?)", documentId, projectId, path, revision, title(path), hash, content);
        } else {
            String existingHash = jdbc.query("select content_hash from world_document where id = ?", (rs, row) -> rs.getString(1), documentId).stream().findFirst().orElse("");
            if (hash.equals(existingHash)) return Map.of("id", documentId, "path", path, "revision", revision, "contentHash", hash, "chunkCount", jdbc.queryForObject("select count(*) from world_chunk where document_id = ?", Integer.class, documentId));
            jdbc.update("update world_document set content_hash = ?, content = ?, indexed_at = now() where id = ?", hash, content, documentId);
            jdbc.update("delete from world_chunk where document_id = ?", documentId);
        }
        int chunkSize = 2400;
        int chunkIndex = 0;
        for (int start = 0; start < content.length() || (content.isEmpty() && start == 0); start += chunkSize) {
            String chunk = content.substring(start, Math.min(content.length(), start + chunkSize));
            jdbc.update("insert into world_chunk(document_id, chunk_index, heading, content, token_count) values (?, ?, ?, ?, ?)", documentId, chunkIndex++, null, chunk, Math.max(1, chunk.length() / 2));
            if (content.isEmpty()) break;
        }
        return Map.of("id", documentId, "path", path, "revision", revision, "contentHash", hash, "chunkCount", chunkIndex);
    }

    public List<Map<String, Object>> search(UUID userId, UUID projectId, String query, int limit) {
        authorization.requireView(userId, projectId);
        String normalized = query == null ? "" : query.trim();
        if (normalized.isBlank()) return List.of();
        if (normalized.length() > 500) throw ApiException.badRequest("WORLD_QUERY_TOO_LARGE", "World search query is too large");
        int bounded = Math.max(1, Math.min(50, limit));
        List<String> terms = searchTerms(normalized);
        String textVector = "to_tsvector('simple', coalesce(c.heading, '') || ' ' || c.content)";
        String fullTextMatch = textVector + " @@ plainto_tsquery('simple', ?::text)";
        String condition = "(" + String.join(" or ", terms.stream().map(ignored -> "position(? in lower(c.content)) > 0 or position(? in lower(coalesce(c.heading, ''))) > 0 or position(? in lower(d.path)) > 0").toList()) + " or " + fullTextMatch + ")";
        String rank = String.join(" + ", terms.stream().map(ignored -> "case when position(? in lower(c.content)) > 0 or position(? in lower(coalesce(c.heading, ''))) > 0 or position(? in lower(d.path)) > 0 then 1 else 0 end").toList()) + " + case when " + fullTextMatch + " then 2 else 0 end";
        String sql = "select c.id, d.path, d.revision, c.chunk_index, c.heading, c.content, d.content_hash from world_chunk c join world_document d on d.id = c.document_id where d.project_id = ? and d.revision = (select max(latest.revision) from world_document latest where latest.project_id = d.project_id and latest.path = d.path) and " + condition + " order by (" + rank + ") desc, d.indexed_at desc, c.chunk_index limit ?";
        java.util.ArrayList<Object> parameters = new java.util.ArrayList<>(); parameters.add(projectId);
        for (String term : terms) { String lower = term.toLowerCase(java.util.Locale.ROOT); parameters.add(lower); parameters.add(lower); parameters.add(lower); }
        parameters.add(normalized);
        for (String term : terms) { String lower = term.toLowerCase(java.util.Locale.ROOT); parameters.add(lower); parameters.add(lower); parameters.add(lower); }
        parameters.add(normalized);
        parameters.add(bounded);
        List<Map<String, Object>> matches = new java.util.ArrayList<>(jdbc.queryForList(sql, parameters.toArray()));
        if (matches.size() < bounded) matches.addAll(graph.searchConfirmed(projectId, normalized, bounded - matches.size()));
        return matches.stream().limit(bounded).toList();
    }

    private List<String> searchTerms(String query) {
        java.util.LinkedHashSet<String> terms = new java.util.LinkedHashSet<>();
        for (String token : query.split("[\\s，。！？；：、,.!?;:()（）\\[\\]{}]+")) {
            if (token.isBlank()) continue;
            if (token.length() <= 12) terms.add(token);
            else {
                for (int i = 0; i < token.length() - 1 && terms.size() < 12; i++) {
                    String pair = token.substring(i, i + 2);
                    if (pair.codePoints().anyMatch(Character::isIdeographic)) terms.add(pair);
                }
            }
            if (terms.size() >= 12) break;
        }
        if (terms.isEmpty()) terms.add(query.substring(0, Math.min(12, query.length())));
        return terms.stream().limit(12).toList();
    }

    private String normalizePath(String path) {
        if (path == null || path.isBlank() || path.length() > 512) throw ApiException.badRequest("INVALID_WORLD_PATH", "World document path is invalid");
        String normalized = path.replace('\\', '/');
        if (normalized.startsWith("/") || normalized.contains(":") || List.of(normalized.split("/", -1)).stream().anyMatch(part -> part.isBlank() || part.equals(".") || part.equals(".."))) throw ApiException.badRequest("INVALID_WORLD_PATH", "World document path is invalid");
        return normalized;
    }
    private String title(String path) { int slash = path.lastIndexOf('/'); return path.substring(slash + 1); }
    private String sha256(String value) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); } catch (Exception e) { throw new IllegalStateException(e); } }
    public record IndexRequest(String path, Long revision, String content) { }
}
