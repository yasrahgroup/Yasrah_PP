package com.project;

import com.project.modules.estimation.application.dto.EstimationDtos.EstimationDetailResponse;
import com.project.modules.estimation.application.service.EstimationService;
import com.project.modules.estimation.domain.model.EstimationRecordEntity;
import com.project.modules.estimation.domain.model.EstimationRecordItemEntity;
import com.project.modules.estimation.infrastructure.repository.EstimationRecordItemRepository;
import com.project.modules.estimation.infrastructure.repository.EstimationRecordRepository;
import com.project.modules.estimation.infrastructure.repository.TaxConfigurationRepository;
import com.project.modules.glass3dstudio.domain.model.Glass3dConfigurationEntity;
import com.project.modules.glass3dstudio.domain.repository.Glass3dConfigurationRepository;
import com.project.modules.glassengineering.infrastructure.repository.GlassConfigurationRepository;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.sales.application.service.SalesService;
import com.project.modules.sitesurvey.infrastructure.repository.SiteSurveyOpeningRepository;
import com.project.modules.sitesurvey.infrastructure.repository.SiteSurveyRepository;
import com.project.modules.tenancy.api.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class Glass3dEstimationPhase5Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    @Test
    void approved3dConfigurationGeneratesReproducibleEstimationWithPrecisionPreserved() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);
        UUID config3dId = UUID.randomUUID();

        Glass3dConfigurationEntity config = new Glass3dConfigurationEntity();
        config.setId(config3dId);
        config.setCompanyId(tenantId);
        config.setCode("3D-CFG-500");
        config.setName("Laminated Acoustic Facade");
        config.setGlassType("LAMINATED");
        config.setWidthMm(new BigDecimal("2450.50"));
        config.setHeightMm(new BigDecimal("1800.25"));
        config.setThicknessMm(new BigDecimal("17.52"));
        config.setEdgeType("POLISHED");
        config.setSurfaceTreatment("TEMPERED");
        config.setStatus("DRAFT");

        Glass3dConfigurationRepository repo3d = mock(Glass3dConfigurationRepository.class);
        EstimationRecordRepository estRepo = mock(EstimationRecordRepository.class);
        EstimationRecordItemRepository itemRepo = mock(EstimationRecordItemRepository.class);

        when(repo3d.findByIdAndCompanyId(config3dId, tenantId)).thenReturn(Optional.of(config));
        when(estRepo.saveAndFlush(any(EstimationRecordEntity.class))).thenAnswer(inv -> {
            EstimationRecordEntity e = inv.getArgument(0);
            if (e.getId() == null) e.setId(UUID.randomUUID());
            return e;
        });
        when(estRepo.save(any(EstimationRecordEntity.class))).thenAnswer(inv -> inv.getArgument(0));
        when(itemRepo.save(any(EstimationRecordItemEntity.class))).thenAnswer(inv -> {
            EstimationRecordItemEntity i = inv.getArgument(0);
            if (i.getId() == null) i.setId(UUID.randomUUID());
            return i;
        });

        EstimationService service = new EstimationService(
                estRepo, itemRepo, mock(TaxConfigurationRepository.class),
                mock(SiteSurveyRepository.class), mock(SiteSurveyOpeningRepository.class),
                mock(SalesService.class), (GlassConfigurationRepository) null, repo3d
        );

        assertThrows(ConflictException.class,
                () -> service.createFromGlass3dConfiguration(config3dId, UUID.randomUUID(), null, "AED", 3));

        config.setStatus("APPROVED");
        EstimationDetailResponse res = service.createFromGlass3dConfiguration(
                config3dId, UUID.randomUUID(), null, "AED", 3);

        assertNotNull(res.estimation().id());
        assertTrue(res.estimation().finalAmount().compareTo(BigDecimal.ZERO) > 0);
        assertEquals(new BigDecimal("2450.50"), res.items().get(0).widthMm());
        assertEquals(new BigDecimal("1800.25"), res.items().get(0).heightMm());
        assertEquals(new BigDecimal("17.52"), res.items().get(0).thicknessMm());
    }
}
