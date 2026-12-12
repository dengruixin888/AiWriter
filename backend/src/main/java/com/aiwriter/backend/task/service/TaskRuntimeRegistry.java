package com.aiwriter.backend.task.service;

import org.springframework.stereotype.Component;

import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;

@Component
public class TaskRuntimeRegistry {
    private final ConcurrentHashMap<UUID, AtomicBoolean> cancellations = new ConcurrentHashMap<>();

    public AtomicBoolean register(UUID taskId) {
        AtomicBoolean token = new AtomicBoolean(false);
        cancellations.put(taskId, token);
        return token;
    }

    public AtomicBoolean registerIfAbsent(UUID taskId) {
        return cancellations.computeIfAbsent(taskId, ignored -> new AtomicBoolean(false));
    }

    public void cancel(UUID taskId) {
        AtomicBoolean token = cancellations.get(taskId);
        if (token != null) token.set(true);
    }

    public void clear(UUID taskId) { cancellations.remove(taskId); }
}
