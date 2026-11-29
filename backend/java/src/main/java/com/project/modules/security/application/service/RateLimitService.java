package com.project.modules.security.application.service;

import com.project.modules.platformsettings.domain.exception.TooManyRequestsException;
import org.springframework.stereotype.Service;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory sliding-window rate limiter for authentication endpoints.
 */
@Service
public class RateLimitService {

    private static final int MAX_TRACKED_KEYS = 10_000;

    private final ConcurrentHashMap<String, Deque<Long>> buckets = new ConcurrentHashMap<>();
    private final Object bucketCreationLock = new Object();

    public void checkLimit(String key, int maxRequests, long windowSeconds) {
        if (key == null || key.isBlank()) {
            throw new IllegalArgumentException("Rate limit key must not be blank");
        }
        if (maxRequests < 1 || windowSeconds < 1 || windowSeconds > Long.MAX_VALUE / 1_000L) {
            throw new IllegalArgumentException("Rate limit and window must be positive");
        }

        long windowMs = windowSeconds * 1000L;
        while (true) {
            Deque<Long> timestamps = buckets.get(key);
            if (timestamps == null) {
                synchronized (bucketCreationLock) {
                    timestamps = buckets.get(key);
                    if (timestamps == null) {
                        if (buckets.size() >= MAX_TRACKED_KEYS) {
                            pruneExpiredEntries(System.currentTimeMillis() - windowMs);
                            if (buckets.size() >= MAX_TRACKED_KEYS) {
                                throw new TooManyRequestsException("Too many requests. Please try again shortly.");
                            }
                        }
                        timestamps = new ArrayDeque<>();
                        buckets.put(key, timestamps);
                    }
                }
            }
            synchronized (timestamps) {
                if (buckets.get(key) != timestamps) {
                    continue;
                }
                long nowMs = System.currentTimeMillis();
                long cutoffMs = nowMs - windowMs;
                while (!timestamps.isEmpty() && timestamps.peekFirst() <= cutoffMs) {
                    timestamps.pollFirst();
                }
                if (timestamps.size() >= maxRequests) {
                    throw new TooManyRequestsException("Too many requests. Please try again shortly.");
                }
                timestamps.addLast(nowMs);
                return;
            }
        }
    }

    private void pruneExpiredEntries(long cutoffMs) {
        buckets.entrySet().removeIf(entry -> {
            Deque<Long> q = entry.getValue();
            synchronized (q) {
                while (!q.isEmpty() && q.peekFirst() <= cutoffMs) {
                    q.pollFirst();
                }
                return q.isEmpty();
            }
        });
    }
}
