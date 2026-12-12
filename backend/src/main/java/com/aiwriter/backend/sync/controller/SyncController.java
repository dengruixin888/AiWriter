package com.aiwriter.backend.sync.controller;

import com.aiwriter.backend.sync.service.SyncService;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
public class SyncController {
    private final SyncService sync;
    public SyncController(SyncService sync) { this.sync = sync; }
    @GetMapping("/sync/pull")
    public SyncService.PullResponse pull(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestParam(defaultValue = "0") long afterRevision) { return sync.pull(userId, projectId, afterRevision); }
    @GetMapping("/sync/status")
    public SyncService.SyncStatus status(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestParam(defaultValue = "0") long afterRevision) { return sync.status(userId, projectId, afterRevision); }
    @PostMapping("/sync/push")
    public SyncService.PushResponse push(@RequestAttribute UUID userId, @PathVariable UUID projectId, @Valid @RequestBody SyncService.PushRequest request) { return sync.push(userId, projectId, request); }
    @PostMapping("/backup")
    public SyncService.BackupManifest backup(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestBody SyncService.BackupRequest request) { return sync.backup(userId, projectId, request); }
    @GetMapping("/backup/latest")
    public SyncService.BackupSnapshot latestBackup(@RequestAttribute UUID userId, @PathVariable UUID projectId) { return sync.latestBackup(userId, projectId); }
}
