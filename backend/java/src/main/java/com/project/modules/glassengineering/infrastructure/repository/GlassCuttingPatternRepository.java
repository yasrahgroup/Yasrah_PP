package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.GlassCuttingPatternEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface GlassCuttingPatternRepository extends JpaRepository<GlassCuttingPatternEntity, UUID> {
    List<GlassCuttingPatternEntity> findAllByOrderByNameAsc();
    List<GlassCuttingPatternEntity> findByNameContainingIgnoreCaseOrGlassSpecContainingIgnoreCaseOrderByNameAsc(String name, String glassSpec);
}
