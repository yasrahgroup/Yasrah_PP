package com.project.modules.security.application.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public class AuthDtos {

    public record LoginRequest(
            @NotBlank(message = "Username is required")
            @Size(max = 80, message = "Username must be at most 80 characters") String username,
            @NotBlank(message = "Password is required") String password,
            String deviceId
    ) {}

    public record RefreshTokenRequest(
            @NotBlank(message = "Refresh token is required") String refreshToken,
            String deviceId
    ) {}

    public record LogoutRequest(
            String refreshToken
    ) {}

    public record UserResponse(
            UUID id,
            String username,
            String fullName,
            String role,
            boolean active,
            Instant createdAt,
            UUID tenantId
    ) {}

    public record TokenResponse(
            String accessToken,
            String tokenType,
            long expiresIn,
            String refreshToken,
            UserResponse user
    ) {}
}
