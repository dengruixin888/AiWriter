package com.aiwriter.backend.prompt.service;

import com.aiwriter.backend.common.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;

@Service
public class JdbcPromptRegistryService implements PromptRegistryService {
    private final JdbcTemplate jdbc;

    public JdbcPromptRegistryService(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<PromptSummary> listAvailablePrompts(UUID projectId) {
        return jdbc.query("""
                select p.prompt_key, p.title, p.description
                  from prompt_definition p
                  left join project_prompt pp on pp.prompt_id = p.id and pp.project_id = ?
                 where p.enabled = true and p.archived_at is null and coalesce(pp.enabled, true) = true
                 order by p.prompt_key
                """, (rs, row) -> new PromptSummary(rs.getString(1), rs.getString(2), rs.getString(3)), projectId);
    }

    @Override
    public List<PromptSummary> listPublishedPrompts() {
        return jdbc.query("""
                select prompt_key, title, description
                  from prompt_definition
                 where enabled = true and archived_at is null
                 order by updated_at desc, title, prompt_key
                """, (rs, row) -> new PromptSummary(rs.getString(1), rs.getString(2), rs.getString(3)));
    }

    @Override
    public PromptDirectoryPrompt buildDirectoryPrompt(UUID projectId) {
        String entries = listAvailablePrompts(projectId).stream()
                .map(prompt -> "[" + prompt.promptKey() + ": " + prompt.description() + "]")
                .reduce((left, right) -> left + "、" + right).orElse("（暂无）");
        return new PromptDirectoryPrompt("可用提示词：" + entries + "。如需完整内容，请调用 load_prompt(prompt_key)。");
    }

    @Override
    public LoadedPrompt loadPrompt(UUID projectId, String promptKey) {
        return jdbc.query("""
                select p.prompt_key, p.title, v.version, v.content
                  from prompt_definition p
                  join prompt_version v on v.prompt_id = p.id
                  left join project_prompt pp on pp.prompt_id = p.id and pp.project_id = ?
                 where p.prompt_key = ? and p.enabled = true and p.archived_at is null and coalesce(pp.enabled, true) = true
                 order by v.version desc limit 1
                """, (rs, row) -> new LoadedPrompt(rs.getString(1), rs.getString(2), rs.getInt(3), rs.getString(4)), projectId, promptKey)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Prompt is not available: " + promptKey));
    }

    @Override
    public LoadedPrompt loadPublishedPrompt(String promptKey) {
        return jdbc.query("""
                select p.prompt_key, p.title, v.version, v.content
                  from prompt_definition p
                  join prompt_version v on v.prompt_id = p.id
                 where p.prompt_key = ? and p.enabled = true and p.archived_at is null
                 order by v.version desc limit 1
                """, (rs, row) -> new LoadedPrompt(rs.getString(1), rs.getString(2), rs.getInt(3), rs.getString(4)), promptKey)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Prompt is not published: " + promptKey));
    }
}
