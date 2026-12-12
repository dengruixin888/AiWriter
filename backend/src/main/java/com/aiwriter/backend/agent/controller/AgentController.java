package com.aiwriter.backend.agent.controller;

import com.aiwriter.backend.agent.service.EvaluationService;
import com.aiwriter.backend.agent.service.ConsistencyService;
import com.aiwriter.backend.agent.service.AgentRunService;
import com.aiwriter.backend.agent.service.AgentSnapshotService;
import com.aiwriter.backend.agent.service.MemoryService;
import com.aiwriter.backend.agent.service.PlanningService;
import com.aiwriter.backend.agent.service.PolicyGate;
import com.aiwriter.backend.agent.service.UsageTraceService;
import com.aiwriter.backend.agent.service.WorldKnowledgeService;
import com.aiwriter.backend.agent.service.WorldGraphService;
import com.aiwriter.backend.agent.service.ToolRegistryService;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/agent")
public class AgentController {
    private final MemoryService memories;
    private final PlanningService planning;
    private final WorldKnowledgeService world;
    private final WorldGraphService graph;
    private final ToolRegistryService tools;
    private final PolicyGate policy;
    private final UsageTraceService usage;
    private final EvaluationService evaluations;
    private final ConsistencyService consistency;
    private final AgentRunService runs;
    private final AgentSnapshotService snapshots;
    private final ProjectAuthorizationService authorization;

    public AgentController(MemoryService memories, PlanningService planning, WorldKnowledgeService world, WorldGraphService graph, ToolRegistryService tools, PolicyGate policy, UsageTraceService usage, EvaluationService evaluations, ConsistencyService consistency, AgentRunService runs, AgentSnapshotService snapshots, ProjectAuthorizationService authorization) {
        this.memories = memories; this.planning = planning; this.world = world; this.graph = graph; this.tools = tools; this.policy = policy; this.usage = usage; this.evaluations = evaluations; this.consistency = consistency; this.runs = runs; this.snapshots = snapshots; this.authorization = authorization;
    }

    @PostMapping("/plans")
    public Map<String, Object> createPlan(@RequestAttribute UUID userId, @PathVariable UUID projectId, @Valid @RequestBody PlanCreateRequest request) {
        return planning.create(userId, projectId, request.sessionId(), request.intent(), request.goal(), request.maxSteps());
    }

    @GetMapping("/memory")
    public List<Map<String, Object>> memory(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestParam(required = false) String q, @RequestParam(defaultValue = "20") int limit) { return memories.search(userId, projectId, q, limit); }

    @PostMapping("/memory")
    public Map<String, Object> createMemory(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestBody MemoryService.MemoryRequest request) { return memories.create(userId, projectId, request); }

    @PatchMapping("/memory/{memoryId}")
    public Map<String, Object> updateMemory(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID memoryId, @RequestBody Map<String, String> request) { return memories.updateStatus(userId, projectId, memoryId, request == null ? null : request.get("status")); }

    @PostMapping("/world/index")
    public Map<String, Object> indexWorld(@RequestAttribute UUID userId, @PathVariable UUID projectId, @Valid @RequestBody WorldKnowledgeService.IndexRequest request) { return world.index(userId, projectId, request); }

    @PostMapping("/world/reindex")
    public Map<String, Object> reindexWorld(@RequestAttribute UUID userId, @PathVariable UUID projectId) { return world.reindex(userId, projectId); }

    @GetMapping("/world/search")
    public List<Map<String, Object>> searchWorld(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestParam String q, @RequestParam(defaultValue = "8") int limit) { return world.search(userId, projectId, q, limit); }

    @GetMapping("/world/graph")
    public Map<String, Object> worldGraph(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestParam(required = false) String q, @RequestParam(defaultValue = "PROPOSED") String status, @RequestParam(defaultValue = "50") int limit) { return graph.list(userId, projectId, status, q, limit); }

    @PatchMapping("/world/graph/entities/{entityId}")
    public Map<String, Object> updateWorldEntity(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID entityId, @RequestBody Map<String, String> request) { return graph.updateStatus(userId, projectId, "ENTITY", entityId, request == null ? null : request.get("status")); }

    @PatchMapping("/world/graph/facts/{factId}")
    public Map<String, Object> updateWorldFact(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID factId, @RequestBody Map<String, String> request) { return graph.updateStatus(userId, projectId, "FACT", factId, request == null ? null : request.get("status")); }

    @GetMapping("/plans")
    public List<Map<String, Object>> listPlans(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestParam(required = false) UUID sessionId, @RequestParam(defaultValue = "20") int limit) { return planning.list(userId, projectId, sessionId, limit); }

    @GetMapping("/plans/{planId}")
    public Map<String, Object> getPlan(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID planId) { return planning.get(userId, projectId, planId); }

    @PatchMapping("/plans/{planId}/steps/{stepIndex}")
    public Map<String, Object> updateStep(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID planId, @PathVariable int stepIndex, @RequestBody Map<String, Object> request) { return planning.updateStep(userId, projectId, planId, stepIndex, request == null ? null : String.valueOf(request.get("status")), request == null ? Map.of() : (request.get("output") instanceof Map<?, ?> output ? castMap(output) : Map.of())); }

    @PostMapping("/policy/check")
    public PolicyGate.Decision checkPolicy(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestBody PolicyRequest request) { return policy.check(userId, projectId, request.tool(), request.path(), request.paths(), request.confirmed()); }

    @PostMapping("/trace")
    public void trace(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestBody UsageTraceService.TraceRequest request) { usage.trace(userId, projectId, request); }

    @PostMapping("/usage")
    public void usage(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestBody UsageTraceService.UsageRequest request) { usage.usage(userId, projectId, request); }

    @GetMapping("/usage/summary")
    public List<Map<String, Object>> usageSummary(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestParam(defaultValue = "30") int days) { return usage.summary(userId, projectId, days); }

    @PostMapping("/runs/{runId}/children")
    public List<Map<String, Object>> spawnChildren(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID runId, @RequestBody List<AgentRunService.ChildSpec> children) { return runs.spawnChildren(userId, projectId, runId, children); }

    @GetMapping("/runs/{runId}/children")
    public Map<String, Object> aggregateChildren(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID runId) { return runs.aggregateChildren(userId, projectId, runId); }

    @PostMapping("/runs/{runId}/checkpoint")
    public Map<String, Object> checkpointRun(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID runId, @RequestBody RunCheckpointRequest request) { return runs.checkpoint(userId, projectId, runId, request.sessionId(), request.planId(), request.taskId(), request.deviceId(), request.status(), request.currentStep(), request.checkpoint()); }

    @PostMapping("/runs/{runId}/claim")
    public Map<String, Object> claimRun(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID runId, @RequestBody RunClaimRequest request) { return runs.claim(userId, projectId, runId, request.deviceId(), request.leaseSeconds()); }

    @PostMapping("/runs/{runId}/release")
    public Map<String, Object> releaseRun(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID runId, @RequestBody RunReleaseRequest request) { return runs.release(userId, projectId, runId, request.deviceId(), request.status()); }

    @GetMapping("/runs/{runId}")
    public Map<String, Object> getRun(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID runId) { return runs.get(userId, projectId, runId); }

    @PutMapping("/runs/{runId}/snapshot")
    public Map<String, Object> putRunSnapshot(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID runId, @RequestBody AgentSnapshotService.SnapshotRequest request) { return snapshots.put(userId, projectId, runId, request.deviceId(), request.expectedRevision(), request.ciphertext()); }

    @GetMapping("/runs/{runId}/snapshot")
    public Map<String, Object> getRunSnapshot(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID runId) { return snapshots.get(userId, projectId, runId); }

    @DeleteMapping("/runs/{runId}/snapshot")
    public void deleteRunSnapshot(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID runId) { snapshots.delete(userId, projectId, runId); }

    @GetMapping("/runs")
    public List<Map<String, Object>> listRuns(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestParam(required = false) UUID sessionId, @RequestParam(defaultValue = "20") int limit) { return runs.list(userId, projectId, sessionId, limit); }

    @GetMapping("/consistency/check")
    public Map<String, Object> consistencyCheck(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestParam(defaultValue = "50") int limit) { return consistency.checkMemoryConflicts(userId, projectId, limit); }

    @PostMapping("/evaluation")
    public void evaluation(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestBody EvaluationService.EvaluationRequest request) { evaluations.record(userId, projectId, request); }

    @GetMapping("/evaluation/{requestId}/replay")
    public Map<String, Object> replay(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID requestId, @RequestParam(defaultValue = "100") int limit) { return evaluations.replay(userId, projectId, requestId, limit); }

    @GetMapping("/evaluation/summary")
    public List<Map<String, Object>> evaluationSummary(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestParam(defaultValue = "30") int days) { return evaluations.summary(userId, projectId, days); }

    @GetMapping("/config")
    public Map<String, Object> config(@RequestAttribute UUID userId, @PathVariable UUID projectId) {
        authorization.requireView(userId, projectId);
        return Map.of("maxAgentRounds", 12, "maxContextFiles", 24, "maxContextCharacters", 80_000, "writeConfirmationRequired", true, "networkToolsEnabled", false);
    }

    @GetMapping("/tools")
    public List<Map<String, Object>> tools(@RequestAttribute UUID userId, @PathVariable UUID projectId) { return tools.list(userId, projectId); }

    private Map<String, Object> castMap(Map<?, ?> value) { Map<String, Object> result = new LinkedHashMap<>(); value.forEach((key, item) -> result.put(String.valueOf(key), item)); return result; }
    public record PlanCreateRequest(@NotBlank @Size(max = 64) String intent, @Size(max = 100_000) String goal, UUID sessionId, Integer maxSteps) { }
    public record RunCheckpointRequest(UUID sessionId, UUID planId, UUID taskId, String deviceId, String status, String currentStep, Map<String, Object> checkpoint) { }
    public record RunClaimRequest(String deviceId, int leaseSeconds) { }
    public record RunReleaseRequest(String deviceId, String status) { }
    public record PolicyRequest(@NotBlank String tool, String path, List<String> paths, boolean confirmed) { }
}
