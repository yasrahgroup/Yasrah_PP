package com.project.modules.security.web.controller;

import com.project.modules.security.application.dto.AuthDtos.*;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import com.project.modules.security.application.service.RateLimitService;
import com.project.modules.security.api.UserPrincipal;
import com.project.modules.security.application.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
public class AuthController {

    private final AuthService authService;
    private final UserRepository userRepository;
    private final RateLimitService rateLimitService;

    public AuthController(
            AuthService authService,
            UserRepository userRepository,
            RateLimitService rateLimitService
    ) {
        this.authService = authService;
        this.userRepository = userRepository;
        this.rateLimitService = rateLimitService;
    }

    @PostMapping("/login")
    public TokenResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest httpRequest) {
        String ip = extractClientIp(httpRequest);
        rateLimitService.checkLimit("login:" + ip, 60, 60);
        rateLimitService.checkLimit(
                "login:username:" + request.username().trim().toLowerCase(Locale.ROOT),
                10,
                15 * 60
        );
        return authService.login(request, ip);
    }

    @PostMapping("/refresh")
    public TokenResponse refresh(@Valid @RequestBody RefreshTokenRequest request, HttpServletRequest httpRequest) {
        String ip = extractClientIp(httpRequest);
        rateLimitService.checkLimit("refresh:" + ip, 20, 60);
        return authService.refresh(request, ip);
    }

    @PostMapping("/logout")
    public Map<String, String> logout(
            @RequestBody(required = false) LogoutRequest request,
            @AuthenticationPrincipal UserPrincipal principal,
            HttpServletRequest httpRequest
    ) {
        String refreshToken = request != null ? request.refreshToken() : null;
        String authHeader = httpRequest.getHeader("Authorization");
        String accessToken = (authHeader != null && authHeader.startsWith("Bearer "))
                ? authHeader.substring(7).trim()
                : null;
        authService.logout(principal != null ? principal.getId() : null, refreshToken, accessToken, extractClientIp(httpRequest));
        return Map.of("message", "Logged out successfully");
    }

    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal UserPrincipal principal) {
        UserEntity user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        return authService.toUserResponse(user);
    }

    private String extractClientIp(HttpServletRequest request) {
        return request.getRemoteAddr();
    }
}
