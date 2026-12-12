package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.TenantFeatureEntity;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

@Repository
public class TenantFeatureRepository {

    @PersistenceContext
    private EntityManager entityManager;

    public TenantFeatureRepository() {}

    public TenantFeatureRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Transactional
    public TenantFeatureEntity save(TenantFeatureEntity entity) {
        return entityManager.merge(entity);
    }

    @Transactional(readOnly = true)
    public List<TenantFeatureEntity> findByTenantId(UUID tenantId) {
        return entityManager.createQuery(
                        "select tf from TenantFeatureEntity tf where tf.tenantId = :tenantId",
                        TenantFeatureEntity.class)
                .setParameter("tenantId", tenantId)
                .getResultList();
    }

    @Transactional(readOnly = true)
    public Optional<TenantFeatureEntity> findByTenantIdAndFeatureKey(UUID tenantId, String featureKey) {
        return Optional.ofNullable(entityManager.createQuery(
                        "select tf from TenantFeatureEntity tf where tf.tenantId = :tenantId and tf.featureKey = :featureKey",
                        TenantFeatureEntity.class)
                .setParameter("tenantId", tenantId)
                .setParameter("featureKey", featureKey)
                .getSingleResult());
    }

    @Transactional(readOnly = true)
    public boolean existsByTenantIdAndFeatureKey(UUID tenantId, String featureKey) {
        return entityManager.createQuery(
                        "select count(tf) > 0 from TenantFeatureEntity tf where tf.tenantId = :tenantId and tf.featureKey = :featureKey",
                        Boolean.class)
                .setParameter("tenantId", tenantId)
                .setParameter("featureKey", featureKey)
                .getSingleResult();
    }

    @Transactional
    public void deleteByTenantIdAndFeatureKey(UUID tenantId, String featureKey) {
        entityManager.createQuery(
                        "delete from TenantFeatureEntity tf where tf.tenantId = :tenantId and tf.featureKey = :featureKey")
                .setParameter("tenantId", tenantId)
                .setParameter("featureKey", featureKey)
                .executeUpdate();
    }
}