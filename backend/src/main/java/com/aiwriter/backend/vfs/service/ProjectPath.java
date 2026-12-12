package com.aiwriter.backend.vfs.service;

import com.aiwriter.backend.common.ApiException;

import java.text.Normalizer;

public final class ProjectPath {
    private ProjectPath() { }

    public static String normalize(String input) {
        if (input == null || input.isBlank() || input.indexOf('\0') >= 0 || input.contains("\\")) {
            throw ApiException.badRequest("INVALID_PATH", "Path must be a non-empty project-relative POSIX path");
        }
        String normalized = Normalizer.normalize(input.trim(), Normalizer.Form.NFC);
        if (normalized.startsWith("/") || normalized.matches("^[A-Za-z]:.*")) {
            throw ApiException.badRequest("INVALID_PATH", "Absolute paths are not allowed");
        }
        String[] segments = normalized.split("/", -1);
        if (segments.length > 24) throw ApiException.badRequest("INVALID_PATH", "Path is too deep");
        for (String segment : segments) {
            if (segment.isBlank() || segment.equals(".") || segment.equals("..") || segment.length() > 180) {
                throw ApiException.badRequest("INVALID_PATH", "Path contains an invalid segment");
            }
        }
        if (normalized.length() > 512) throw ApiException.badRequest("INVALID_PATH", "Path is too long");
        return normalized;
    }
}
