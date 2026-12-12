package com.aiwriter.backend.vfs.service;

import com.aiwriter.backend.common.ApiException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class ProjectPathTest {
    @Test void normalizesValidPosixPath() { assertEquals("设定/00_世界观.md", ProjectPath.normalize(" 设定/00_世界观.md ")); }
    @Test void rejectsTraversal() { assertThrows(ApiException.class, () -> ProjectPath.normalize("../secret.md")); }
    @Test void rejectsAbsolutePath() { assertThrows(ApiException.class, () -> ProjectPath.normalize("C:/secret.md")); }
    @Test void rejectsBackslash() { assertThrows(ApiException.class, () -> ProjectPath.normalize("设定\\世界观.md")); }
}
