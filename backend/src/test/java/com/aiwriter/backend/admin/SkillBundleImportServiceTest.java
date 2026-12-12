package com.aiwriter.backend.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.aiwriter.backend.common.ApiException;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SkillBundleImportServiceTest {
    private final SkillBundleImportService service = new SkillBundleImportService(
            null, new ObjectMapper(), null, "target/test-skills");

    @Test
    void acceptsDirectoryEntriesWithTrailingSlash() throws IOException {
        byte[] archive = zip("novel-writer/", "novel-writer/SKILL.md", "---\nname: novel_writer\ndescription: test\n---\nInstructions");
        Path staging = Files.createTempDirectory("skill-import-test-");

        try {
            assertDoesNotThrow(() -> service.extract(new ByteArrayInputStream(archive), staging));
            assertTrue(Files.isRegularFile(staging.resolve("novel-writer/SKILL.md")));
        } finally {
            deleteTree(staging);
        }
    }

    @Test
    void rejectsDirectoryTraversalEntries() throws IOException {
        byte[] archive = zip("../", "../outside.txt", "outside");
        Path staging = Files.createTempDirectory("skill-import-test-");

        try {
            assertThrows(ApiException.class,
                    () -> service.extract(new ByteArrayInputStream(archive), staging));
        } finally {
            deleteTree(staging);
        }
    }

    @Test
    void includesAllFilesInReferencesAndScriptsDirectories() {
        assertTrue(service.isAllowed("references/guide.pdf"));
        assertTrue(service.isAllowed("scripts/setup.sh"));
        assertEquals("REFERENCE", service.assetType("references/guide.pdf"));
        assertEquals("SCRIPT", service.assetType("scripts/setup.sh"));
        assertTrue(service.isText("sh"));
    }

    @Test
    void keepsChineseReferenceFilesWhenSkillZipHasAnEnclosingFolder() throws IOException {
        String root = "网文创作完整方法论/";
        String referencePath = "references/写前必读清单.md";
        String reference = "写作前先核对正文与上一章衔接。";
        byte[] archive = zipEntries(Map.of(
                root + "SKILL.md", "---\nname: web_novel_method\ndescription: writing\n---\n读取 references/写前必读清单.md",
                root + referencePath, reference,
                root + "references/风格护栏.md", "保持角色声音一致"
        ));
        Path staging = Files.createTempDirectory("skill-import-test-");

        try {
            service.extract(new ByteArrayInputStream(archive), staging);
            SkillBundleImportService.Parsed parsed = service.parse(staging, "网文创作完整方法论.zip");

            assertEquals(root + "SKILL.md", parsed.rootPath());
            assertTrue(parsed.assets().stream().anyMatch(asset -> asset.relativePath().equals(referencePath)));
            assertEquals(reference, Files.readString(staging.resolve(referencePath)));
            assertEquals(2, parsed.assets().stream().filter(asset -> asset.assetType().equals("REFERENCE")).count());
        } finally {
            deleteTree(staging);
        }
    }

    private byte[] zip(String directory, String file, String content) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(output)) {
            zip.putNextEntry(new ZipEntry(directory));
            zip.closeEntry();
            zip.putNextEntry(new ZipEntry(file));
            zip.write(content.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            zip.closeEntry();
        }
        return output.toByteArray();
    }

    private byte[] zipEntries(Map<String, String> entries) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(output)) {
            for (var entry : entries.entrySet()) {
                zip.putNextEntry(new ZipEntry(entry.getKey()));
                zip.write(entry.getValue().getBytes(java.nio.charset.StandardCharsets.UTF_8));
                zip.closeEntry();
            }
        }
        return output.toByteArray();
    }

    private void deleteTree(Path root) throws IOException {
        try (var paths = Files.walk(root)) {
            paths.sorted(java.util.Comparator.reverseOrder()).forEach(path -> {
                try {
                    Files.deleteIfExists(path);
                } catch (IOException error) {
                    throw new RuntimeException(error);
                }
            });
        }
    }
}
