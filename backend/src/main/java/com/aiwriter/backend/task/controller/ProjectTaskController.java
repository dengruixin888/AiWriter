package com.aiwriter.backend.task.controller;

import com.aiwriter.backend.task.service.TaskSubmissionService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/tasks")
public class ProjectTaskController {
    private final TaskSubmissionService tasks;

    public ProjectTaskController(TaskSubmissionService tasks) { this.tasks = tasks; }

    @PostMapping
    public Map<String, Object> submit(@RequestAttribute UUID userId, @PathVariable UUID projectId, @Valid @RequestBody SubmitRequest request) {
        return tasks.submit(userId, projectId, request.type(), request.sessionId());
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestParam(defaultValue = "20") int limit) {
        return tasks.list(userId, projectId, limit);
    }

    public record SubmitRequest(@NotBlank @Size(max = 32) String type, UUID sessionId) { }
}
