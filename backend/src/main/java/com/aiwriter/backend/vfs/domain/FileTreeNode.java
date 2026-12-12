package com.aiwriter.backend.vfs.domain;

import java.util.List;
import java.util.UUID;

public record FileTreeNode(UUID id, String path, String name, String nodeType, long revision,
                           String summary, int wordCount, List<FileTreeNode> children) { }
