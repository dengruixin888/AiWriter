package com.aiwriter.backend.skill.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import java.util.UUID;

public interface SkillRegistryService {
    List<SkillSummary> listAvailableSkills(UUID projectId);
    SkillDirectoryPrompt buildDirectoryPrompt(UUID projectId);
    LoadedSkill loadSkill(UUID projectId, String skillName);
    List<SkillAssetSummary> listUserSkillAssets(UUID userId, String skillName);
    LoadedSkillAsset loadUserSkillAsset(UUID userId, String skillName, String relativePath);

    record SkillSummary(String skillName, String title, String description,
                        String bundleType, int moduleCount, int resourceCount) { }
    record SkillDirectoryPrompt(String text) { }
    record SkillModule(String modulePath, String title, int instructionChars, int resourceCount, int sortOrder) { }
    record SkillAssetSummary(String relativePath, String assetType, String mimeType, long byteSize,
                             String sha256, @JsonProperty("isText") boolean isText) { }
    record LoadedSkill(String skillName, String title, int version, String instructions,
                       String bundleType, String sourcePath, List<SkillModule> modules,
                       List<SkillAssetSummary> assets) { }
    record LoadedSkillAsset(String skillName, String relativePath, String mimeType, long byteSize,
                            String sha256, boolean isText, String content) { }

    LoadedSkillAsset loadSkillAsset(UUID projectId, String skillName, String relativePath);
}
