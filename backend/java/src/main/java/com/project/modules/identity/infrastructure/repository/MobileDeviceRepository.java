package com.project.modules.identity.infrastructure.repository;

import com.project.modules.identity.domain.model.MobileDeviceEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MobileDeviceRepository extends JpaRepository<MobileDeviceEntity, UUID> {
    Optional<MobileDeviceEntity> findByUserIdAndDeviceId(UUID userId, String deviceId);
    List<MobileDeviceEntity> findByUserIdAndIsActiveTrue(UUID userId);
    List<MobileDeviceEntity> findByPushTokenAndIsActiveTrue(String pushToken);
}
