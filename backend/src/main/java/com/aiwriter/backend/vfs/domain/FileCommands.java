package com.aiwriter.backend.vfs.domain;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class FileCommands {
    private FileCommands() { }

    public record ReadFilesCommand(@NotNull @Size(min = 1, max = 32) java.util.List<@NotBlank String> paths) { }
    public record WriteCommand(@NotBlank String path, @NotNull String content, Long expectedRevision) { }
    public record PatchCommand(@NotBlank String path, @NotBlank String searchBlock,
                               @NotNull String replaceBlock, @NotNull Long expectedRevision) { }
    public record DeleteCommand(@NotBlank String path, Long expectedRevision) { }
    public record RollbackCommand(@NotNull java.util.UUID historyId, @NotNull Long expectedRevision) { }
}
