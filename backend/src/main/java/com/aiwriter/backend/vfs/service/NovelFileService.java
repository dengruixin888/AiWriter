package com.aiwriter.backend.vfs.service;

import com.aiwriter.backend.vfs.domain.FileCommands;
import com.aiwriter.backend.vfs.domain.FileContentResponse;
import com.aiwriter.backend.vfs.domain.FileMutationResult;
import com.aiwriter.backend.vfs.domain.FileTreeNode;

import java.util.List;
import java.util.UUID;

public interface NovelFileService {
    List<FileTreeNode> getTree(UUID userId, UUID projectId, String directory);
    List<FileContentResponse> readFiles(UUID userId, UUID projectId, List<String> paths);
    FileMutationResult createOrOverwrite(UUID userId, UUID projectId, FileCommands.WriteCommand command);
    FileMutationResult patch(UUID userId, UUID projectId, FileCommands.PatchCommand command);
    FileMutationResult softDelete(UUID userId, UUID projectId, FileCommands.DeleteCommand command);
    FileMutationResult rollback(UUID userId, UUID projectId, FileCommands.RollbackCommand command);
}
