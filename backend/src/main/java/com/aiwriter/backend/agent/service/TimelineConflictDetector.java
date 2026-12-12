package com.aiwriter.backend.agent.service;

import java.time.DateTimeException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class TimelineConflictDetector {
    private static final Pattern DATE = Pattern.compile("^(\\d{4})(?:-(\\d{2})(?:-(\\d{2}))?)?$");
    private static final Pattern RANGE = Pattern.compile("^(.+?)\\s*(?:\\.\\.|/|至|到|~|～|—|–)\\s*(.+)$");

    private TimelineConflictDetector() { }

    public static List<Map<String, Object>> detect(List<? extends Map<String, ?>> rows) {
        List<Map<String, ?>> timelines = new ArrayList<>();
        rows.stream()
                .filter(row -> "TIMELINE".equalsIgnoreCase(text(row.get("fact_type"))))
                .filter(row -> "CONFIRMED".equalsIgnoreCase(text(row.get("status"))))
                .filter(row -> !text(row.get("subject_name")).isBlank() && !text(row.get("predicate")).isBlank())
                .forEach(timelines::add);
        List<Map<String, Object>> conflicts = new ArrayList<>();
        for (int leftIndex = 0; leftIndex < timelines.size(); leftIndex++) {
            Map<String, ?> left = timelines.get(leftIndex);
            for (int rightIndex = leftIndex + 1; rightIndex < timelines.size(); rightIndex++) {
                Map<String, ?> right = timelines.get(rightIndex);
                if (!same(left.get("subject_name"), right.get("subject_name"))
                        || !same(left.get("predicate"), right.get("predicate"))
                        || same(left.get("object_value"), right.get("object_value"))
                        || !overlaps(text(left.get("temporal_scope")), text(right.get("temporal_scope")))) continue;
                Map<String, Object> conflict = new LinkedHashMap<>();
                conflict.put("type", "POTENTIAL_TIMELINE_CONFLICT");
                conflict.put("subject", text(left.get("subject_name")));
                conflict.put("predicate", text(left.get("predicate")));
                conflict.put("temporalScopes", List.of(text(left.get("temporal_scope")), text(right.get("temporal_scope"))));
                conflict.put("factIds", List.of(left.get("id"), right.get("id")));
                conflict.put("values", List.of(text(left.get("object_value")), text(right.get("object_value"))));
                conflict.put("sourcePaths", List.of(text(left.get("source_path")), text(right.get("source_path"))));
                conflicts.add(conflict);
            }
        }
        return List.copyOf(conflicts);
    }

    private static boolean overlaps(String left, String right) {
        if (left.isBlank() || right.isBlank()) return false;
        Interval leftInterval = parse(left);
        Interval rightInterval = parse(right);
        if (leftInterval != null && rightInterval != null) {
            return !leftInterval.end().isBefore(rightInterval.start()) && !rightInterval.end().isBefore(leftInterval.start());
        }
        return normalize(left).equals(normalize(right));
    }

    private static Interval parse(String value) {
        Matcher range = RANGE.matcher(value.trim());
        if (range.matches()) {
            Interval start = parseInterval(range.group(1).trim());
            Interval end = parseInterval(range.group(2).trim());
            if (start != null && end != null && !end.end().isBefore(start.start())) return new Interval(start.start(), end.end());
            return null;
        }
        return parseInterval(value.trim());
    }

    private static Interval parseInterval(String value) {
        Matcher date = DATE.matcher(value);
        if (!date.matches()) return null;
        try {
            int year = Integer.parseInt(date.group(1));
            if (date.group(2) == null) return new Interval(LocalDate.of(year, 1, 1), LocalDate.of(year, 12, 31));
            int month = Integer.parseInt(date.group(2));
            if (date.group(3) == null) return new Interval(LocalDate.of(year, month, 1), LocalDate.of(year, month, 1).withDayOfMonth(LocalDate.of(year, month, 1).lengthOfMonth()));
            LocalDate day = LocalDate.of(year, month, Integer.parseInt(date.group(3)));
            return new Interval(day, day);
        } catch (DateTimeException | NumberFormatException ignored) { return null; }
    }

    private static boolean same(Object left, Object right) { return normalize(text(left)).equals(normalize(text(right))); }
    private static String normalize(String value) { return value.trim().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT); }
    private static String text(Object value) { return value == null ? "" : String.valueOf(value); }
    private record Interval(LocalDate start, LocalDate end) { }
}
