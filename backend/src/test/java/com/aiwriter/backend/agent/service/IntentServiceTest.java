package com.aiwriter.backend.agent.service;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class IntentServiceTest {
    private final IntentService service = new IntentService();

    @Test
    void routesWorldQuestionsAndExtractsWorldSlot() {
        var result = service.classify("查一下世界观里沈霜的能力规则");
        assertEquals("WORLD_QUERY", result.intent());
        assertTrue(result.slots().contains("world_context"));
        assertTrue(result.confidence() > 0.5);
    }

    @Test
    void prioritizesConsistencyChecksOverGenericFileEdits() {
        assertEquals("CONSISTENCY_CHECK", service.classify("检查人物时间线有没有矛盾").intent());
    }

    @Test
    void fallsBackToChatForUnclassifiedRequests() {
        assertEquals("CHAT", service.classify("你好").intent());
    }
}
