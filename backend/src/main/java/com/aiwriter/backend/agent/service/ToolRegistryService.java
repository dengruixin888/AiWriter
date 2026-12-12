package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ToolRegistryService {
    private static final List<Entry> ENTRIES = List.of(
            new Entry("list_project_files", "VIEW", false, false, "查看项目目录树和摘要"),
            new Entry("read_files", "VIEW", false, false, "批量读取项目文件"),
            new Entry("search_world", "VIEW", false, false, "检索世界观资料并返回来源"),
            new Entry("load_skill", "VIEW", false, false, "加载写作 Skill"),
            new Entry("load_skill_asset", "VIEW", false, false, "读取 Skill 包内资源"),
            new Entry("propose_project_memory", "MEMORY", false, false, "创建待确认项目记忆"),
            new Entry("create_or_overwrite_file", "EDIT", true, false, "创建或覆盖项目文件"),
            new Entry("patch_file_content", "EDIT", true, false, "应用唯一 SEARCH/REPLACE 补丁"),
            new Entry("delete_file", "EDIT", true, true, "软删除项目文件"),
            new Entry("spawn_agent_children", "ORCHESTRATION", false, false, "启动受限的子 Agent")
    );

    private final ProjectAuthorizationService authorization;

    public ToolRegistryService(ProjectAuthorizationService authorization) { this.authorization = authorization; }

    public List<Map<String, Object>> list(UUID userId, UUID projectId) {
        authorization.requireView(userId, projectId);
        return ENTRIES.stream().map(Entry::asMap).toList();
    }

    public boolean contains(String name) { return ENTRIES.stream().anyMatch(entry -> entry.name().equals(name)); }
    public static Entry find(String name) { return ENTRIES.stream().filter(entry -> entry.name().equals(name)).findFirst().orElse(null); }

    public record Entry(String name, String access, boolean requiresConfirmation, boolean ownerOnly, String description) {
        Map<String, Object> asMap() {
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("name", name); result.put("access", access); result.put("requiresConfirmation", requiresConfirmation); result.put("ownerOnly", ownerOnly); result.put("description", description);
            return result;
        }
    }
}
