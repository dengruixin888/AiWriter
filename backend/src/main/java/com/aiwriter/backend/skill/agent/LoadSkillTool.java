package com.aiwriter.backend.skill.agent;

import com.aiwriter.backend.skill.service.SkillRegistryService;
import dev.langchain4j.agent.tool.P;
import dev.langchain4j.agent.tool.Tool;

import java.util.UUID;

public class LoadSkillTool {
    private final SkillRegistryService skills;
    private final UUID projectId;

    public LoadSkillTool(SkillRegistryService skills, UUID projectId) {
        this.skills = skills;
        this.projectId = projectId;
    }

    @Tool("按需加载完整的网文写作技能指令")
    public SkillRegistryService.LoadedSkill loadSkill(@P("技能目录中的 skillName") String skillName) {
        return skills.loadSkill(projectId, skillName);
    }

    @Tool("按需加载写作 Skill 的单个文本资源")
    public SkillRegistryService.LoadedSkillAsset loadSkillAsset(@P("技能目录中的 skillName") String skillName,
                                                                @P("Skill 包内相对路径") String relativePath) {
        return skills.loadSkillAsset(projectId, skillName, relativePath);
    }
}
