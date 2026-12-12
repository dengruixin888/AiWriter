package com.aiwriter.backend.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class RateLimitFilter extends OncePerRequestFilter {
    private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();
    private final int limit;
    private final StringRedisTemplate redis;
    public RateLimitFilter(@Value("${aiwriter.security.requests-per-minute:180}") int limit) { this(limit, null); }
    @org.springframework.beans.factory.annotation.Autowired
    public RateLimitFilter(@Value("${aiwriter.security.requests-per-minute:180}") int limit, ObjectProvider<StringRedisTemplate> redisProvider) {
        this.limit = Math.max(1, limit);
        this.redis = redisProvider == null ? null : redisProvider.getIfAvailable();
    }
    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain) throws ServletException, IOException {
        if (request.getRequestURI().startsWith("/actuator") || request.getRequestURI().startsWith("/v3/api-docs")) { chain.doFilter(request, response); return; }
        Object userId = request.getAttribute("userId");
        String key = (userId == null ? request.getRemoteAddr() : userId.toString()) + ":" + request.getRequestURI();
        if (!allow(key)) { response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value()); response.setHeader("Retry-After", "60"); response.getWriter().write("{\"code\":\"RATE_LIMITED\",\"message\":\"Too many requests\"}"); return; }
        chain.doFilter(request, response);
    }
    private boolean allow(String key) {
        long minute = Instant.now().getEpochSecond() / 60;
        if (redis != null) {
            try {
                String redisKey = "aiwriter:rate:" + minute + ":" + key;
                Long count = redis.opsForValue().increment(redisKey);
                if (count != null && count == 1) redis.expire(redisKey, java.time.Duration.ofSeconds(90));
                if (count != null) return count <= limit;
            } catch (RuntimeException ignored) { /* Redis is an optional acceleration; retain local protection. */ }
        }
        Bucket bucket = buckets.compute(key, (ignored, current) -> current == null || current.expired() ? new Bucket() : current);
        return bucket.allow(limit);
    }
    private static final class Bucket { private final long start = Instant.now().getEpochSecond(); private int count;
        synchronized boolean allow(int limit) { return ++count <= limit; }
        boolean expired() { return Instant.now().getEpochSecond() - start >= 60; }
    }
}
