package com.aiwriter.backend.task;

import com.aiwriter.backend.task.service.TaskRuntimeRegistry;
import org.junit.jupiter.api.Test;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertTrue;

class TaskRuntimeRegistryTest {
    @Test
    void cancellationTokenIsSharedAndCancelled() {
        TaskRuntimeRegistry registry = new TaskRuntimeRegistry();
        UUID taskId = UUID.randomUUID();
        var first = registry.register(taskId);
        var second = registry.registerIfAbsent(taskId);
        registry.cancel(taskId);
        assertTrue(first == second && first.get());
        registry.clear(taskId);
    }
}
