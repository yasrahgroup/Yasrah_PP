package com.project;

import com.project.modules.platformsettings.domain.exception.TooManyRequestsException;
import com.project.modules.security.application.service.RateLimitService;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RateLimitServiceTest {

    private final RateLimitService rateLimitService = new RateLimitService();

    @Test
    void enforcesWindowPerKeyAndKeepsKeysIndependent() {
        rateLimitService.checkLimit("login:client-a", 2, 60);
        rateLimitService.checkLimit("login:client-a", 2, 60);
        rateLimitService.checkLimit("login:client-b", 2, 60);

        assertThatThrownBy(() -> rateLimitService.checkLimit("login:client-a", 2, 60))
                .isInstanceOf(TooManyRequestsException.class);
        rateLimitService.checkLimit("login:client-b", 2, 60);
    }
}
