package com.project.modules.reporting.application.service;

import com.project.modules.platformsettings.config.AppProperties;
import com.project.modules.reporting.application.dto.NotificationDtos.*;
import com.project.modules.identity.domain.model.MobileDeviceEntity;
import com.project.modules.reporting.domain.model.NotificationEntity;
import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.identity.infrastructure.repository.MobileDeviceRepository;
import com.project.modules.reporting.infrastructure.repository.NotificationRepository;
import com.project.modules.identity.infrastructure.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.*;

@Service
public class NotificationService {

    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);

    private final NotificationRepository notificationRepository;
    private final MobileDeviceRepository mobileDeviceRepository;
    private final UserRepository userRepository;
    private final AppProperties properties;
    private final RestClient restClient;

    public NotificationService(
            NotificationRepository notificationRepository,
            MobileDeviceRepository mobileDeviceRepository,
            UserRepository userRepository,
            AppProperties properties,
            RestClient restClient
    ) {
        this.notificationRepository = notificationRepository;
        this.mobileDeviceRepository = mobileDeviceRepository;
        this.userRepository = userRepository;
        this.properties = properties;
        this.restClient = restClient;
    }

    @Transactional
    public DeviceResponse registerDevice(UUID userId, DeviceRegisterRequest request) {
        MobileDeviceEntity device = mobileDeviceRepository
                .findByUserIdAndDeviceId(userId, request.deviceId())
                .orElseGet(MobileDeviceEntity::new);

        device.setUserId(userId);
        device.setDeviceId(request.deviceId());
        device.setPlatform(request.platform());
        if (request.pushToken() != null && !request.pushToken().isBlank()) {
            device.setPushToken(request.pushToken());
        }
        device.setActive(true);
        device.setLastSeenAt(Instant.now());
        MobileDeviceEntity saved = mobileDeviceRepository.save(device);
        return toDeviceResponse(saved);
    }

    @Transactional
    public void unregisterDevice(UUID userId, String idOrDeviceId) {
        MobileDeviceEntity device = null;
        try {
            UUID uuid = UUID.fromString(idOrDeviceId);
            device = mobileDeviceRepository.findById(uuid)
                    .filter(d -> d.getUserId().equals(userId))
                    .orElse(null);
        } catch (IllegalArgumentException ignored) {
            // Try matching by deviceId string
        }
        if (device == null) {
            device = mobileDeviceRepository.findByUserIdAndDeviceId(userId, idOrDeviceId)
                    .orElseThrow(() -> new ResourceNotFoundException("Device not found"));
        }
        device.setActive(false);
        device.setPushToken(null);
        mobileDeviceRepository.save(device);
    }

    @Transactional(readOnly = true)
    public NotificationListResponse listUserNotifications(UUID userId, int page, int pageSize) {
        int safePage = Math.max(1, page) - 1;
        int safeSize = Math.min(Math.max(1, pageSize), 100);
        Page<NotificationEntity> results = notificationRepository.findByUserIdOrderByCreatedAtDesc(
                userId, PageRequest.of(safePage, safeSize));
        long unread = notificationRepository.countByUserIdAndIsReadFalse(userId);
        List<NotificationResponse> items = results.getContent().stream().map(this::toResponse).toList();
        return new NotificationListResponse(items, results.getTotalElements(), unread);
    }

    @Transactional
    public NotificationResponse markAsRead(UUID userId, UUID notificationId) {
        NotificationEntity entity = notificationRepository.findByIdAndUserId(notificationId, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));
        if (!entity.isRead()) {
            entity.setRead(true);
            entity.setReadAt(Instant.now());
            entity = notificationRepository.save(entity);
        }
        return toResponse(entity);
    }

    @Transactional
    public void notifyRoles(
            List<UserRole> roles,
            String title,
            String body,
            String category,
            String entityType,
            String entityId,
            String deepLink
    ) {
        List<UserEntity> recipients = userRepository.findByRoleInAndActiveTrue(roles);
        for (UserEntity user : recipients) {
            notifyUser(user.getId(), title, body, category, entityType, entityId, deepLink);
        }
    }

    @Transactional
    public NotificationResponse notifyUser(
            UUID userId,
            String title,
            String body,
            String category,
            String entityType,
            String entityId,
            String deepLink
    ) {
        NotificationEntity entity = new NotificationEntity();
        entity.setUserId(userId);
        entity.setTenantId(com.project.modules.tenancy.api.TenantContext.currentOrDefault());
        entity.setTitle(title);
        entity.setBody(body);
        entity.setCategory(category);
        entity.setEntityType(entityType);
        entity.setEntityId(entityId);
        entity.setDeepLink(deepLink);
        entity.setRead(false);
        NotificationEntity saved = notificationRepository.save(entity);

        dispatchPushToUserDevices(userId, saved);
        return toResponse(saved);
    }

    private void dispatchPushToUserDevices(UUID userId, NotificationEntity notification) {
        if ("test".equalsIgnoreCase(properties.getEnv())) {
            return;
        }
        List<MobileDeviceEntity> devices = mobileDeviceRepository.findByUserIdAndIsActiveTrue(userId).stream()
                .filter(d -> d.getPushToken() != null && !d.getPushToken().isBlank())
                .toList();
        if (devices.isEmpty()) {
            return;
        }

        List<Map<String, Object>> messages = new ArrayList<>();
        for (MobileDeviceEntity device : devices) {
            Map<String, Object> msg = new LinkedHashMap<>();
            msg.put("to", device.getPushToken());
            msg.put("sound", "default");
            msg.put("title", notification.getTitle());
            msg.put("body", notification.getBody());
            // Never expose sensitive business details in push payload; pass minimal navigation metadata only.
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("notification_id", notification.getId().toString());
            data.put("category", notification.getCategory());
            if (notification.getEntityType() != null) data.put("entity_type", notification.getEntityType());
            if (notification.getEntityId() != null) data.put("entity_id", notification.getEntityId());
            if (notification.getDeepLink() != null) data.put("deep_link", notification.getDeepLink());
            msg.put("data", data);
            messages.add(msg);
        }

        try {
            RestClient.RequestBodySpec req = restClient.post()
                    .uri(properties.getExpoPushUrl())
                    .contentType(MediaType.APPLICATION_JSON);
            if (properties.getExpoAccessToken() != null && !properties.getExpoAccessToken().isBlank()) {
                req = req.header("Authorization", "Bearer " + properties.getExpoAccessToken());
            }
            Map<String, Object> response = req.body(messages)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            if (response != null && response.get("data") instanceof List<?> tickets) {
                for (int i = 0; i < Math.min(tickets.size(), devices.size()); i++) {
                    if (tickets.get(i) instanceof Map<?, ?> ticket
                            && "error".equals(ticket.get("status"))) {
                        Object details = ticket.get("details");
                        if (details instanceof Map<?, ?> detailMap
                                && "DeviceNotRegistered".equals(detailMap.get("error"))) {
                            MobileDeviceEntity bad = devices.get(i);
                            bad.setActive(false);
                            bad.setPushToken(null);
                            mobileDeviceRepository.save(bad);
                        }
                    }
                }
            }
        } catch (Exception ex) {
            log.warn("Push notification dispatch skipped/failed for user {}: {}", userId, ex.getMessage());
        }
    }

    private NotificationResponse toResponse(NotificationEntity entity) {
        return new NotificationResponse(
                entity.getId(),
                entity.getTitle(),
                entity.getBody(),
                entity.getCategory(),
                entity.getEntityType(),
                entity.getEntityId(),
                entity.getDeepLink(),
                entity.isRead(),
                entity.getReadAt(),
                entity.getCreatedAt()
        );
    }

    private DeviceResponse toDeviceResponse(MobileDeviceEntity device) {
        return new DeviceResponse(
                device.getId(),
                device.getUserId(),
                device.getDeviceId(),
                device.getPlatform(),
                device.isActive(),
                device.getCreatedAt(),
                device.getLastSeenAt()
        );
    }
}
