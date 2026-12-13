package com.project.modules.observability.web.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

@RestController
public class HealthController {

    private final JdbcTemplate jdbcTemplate;

    public HealthController(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @GetMapping({"/health", "/health/ready"})
    public ResponseEntity<Map<String, Object>> health() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("status", "ok");
        body.put("timestamp", Instant.now().toString());
        try {
            Integer one = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            body.put("database", one != null && one == 1 ? "up" : "degraded");
        } catch (Exception ex) {
            body.put("database", "down");
            body.put("status", "degraded");
            return ResponseEntity.status(503).body(body);
        }
        return ResponseEntity.ok(body);
    }

    @GetMapping("/health/live")
    public ResponseEntity<Map<String, Object>> liveness() {
        return ResponseEntity.ok(Map.of(
                "status", "alive",
                "timestamp", Instant.now().toString()));
    }

    @GetMapping("/")
    public Map<String, Object> root() {
        return Map.of(
                "message", "Yasrah-Production Planning API",
                "version", "2.0.0",
                "docs", "/docs");
    }
}
