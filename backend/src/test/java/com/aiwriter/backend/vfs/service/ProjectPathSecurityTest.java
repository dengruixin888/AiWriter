package com.aiwriter.backend.vfs.service;

import com.aiwriter.backend.common.ApiException;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertThrows;

class ProjectPathSecurityTest {
    @Test void rejectsNullBytes() { assertThrows(ApiException.class, () -> ProjectPath.normalize("a\0b.md")); }
    @Test void rejectsWindowsDrivePaths() { assertThrows(ApiException.class, () -> ProjectPath.normalize("C:/book.md")); }
    @Test void rejectsTooDeepPaths() { assertThrows(ApiException.class, () -> ProjectPath.normalize("a/b/c/d/e/f/g/h/i/j/k/l/m/n/o/p/q/r/s/t/u/v/w/x/y/z/a.md")); }
}
