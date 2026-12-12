package com.aiwriter.backend.agent.service;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
public class IntentService {
    private static final Pattern WRITE = Pattern.compile("(写入|修改|改写|润色|扩写|缩写|删除|创建|替换|保存|patch|write|edit|delete)", Pattern.CASE_INSENSITIVE);
    private static final Pattern WORLD = Pattern.compile("(世界观|设定|人物|角色|地点|阵营|时间线|能力|物品|规则|world|lore|character|timeline)", Pattern.CASE_INSENSITIVE);
    private static final Pattern PLAN = Pattern.compile("(计划|规划|步骤|拆解|大纲|plan|outline|break down)", Pattern.CASE_INSENSITIVE);
    private static final Pattern CHECK = Pattern.compile("(一致性|矛盾|OOC|检查|核对|consistency|check)", Pattern.CASE_INSENSITIVE);
    private static final Pattern REWRITE = Pattern.compile("(改写|润色|重写|扩写|缩写|rewrite|polish|expand|condense)", Pattern.CASE_INSENSITIVE);

    public IntentResult classify(String input) {
        String text = input == null ? "" : input.trim();
        String intent = "CHAT";
        List<String> slots = new ArrayList<>();
        if (PLAN.matcher(text).find()) intent = "PLAN";
        else if (CHECK.matcher(text).find()) intent = "CONSISTENCY_CHECK";
        else if (WORLD.matcher(text).find() && !WRITE.matcher(text).find()) intent = "WORLD_QUERY";
        else if (REWRITE.matcher(text).find()) intent = "REWRITE";
        else if (WRITE.matcher(text).find()) intent = "FILE_EDIT";
        if (WORLD.matcher(text).find()) slots.add("world_context");
        if (WRITE.matcher(text).find()) slots.add("write_operation");
        if (REWRITE.matcher(text).find()) slots.add("text_transformation");
        double confidence = intent.equals("CHAT") ? 0.45 : slots.size() > 1 ? 0.92 : 0.82;
        return new IntentResult(intent, confidence, slots, text.length() > 0 ? text.substring(0, Math.min(240, text.length())) : "");
    }

    public record IntentResult(String intent, double confidence, List<String> slots, String normalizedInput) { }
}
