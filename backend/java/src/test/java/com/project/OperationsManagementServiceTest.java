package com.project;

import com.project.modules.production.application.dto.OperationsDtos.DowntimeCreate;
import com.project.modules.organization.domain.model.WorkCenterEntity;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ConflictException;
import com.project.modules.production.infrastructure.repository.ShiftHandoverRepository;
import com.project.modules.production.infrastructure.repository.WorkCenterDowntimeRepository;
import com.project.modules.organization.infrastructure.repository.WorkCenterRepository;
import com.project.modules.production.application.service.OperationsManagementService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OperationsManagementServiceTest {

    @Mock private ShiftHandoverRepository handoverRepository;
    @Mock private WorkCenterDowntimeRepository downtimeRepository;
    @Mock private WorkCenterRepository workCenterRepository;

    @Test
    void rejectsDowntimeBeginningInTheFuture() {
        UUID workCenterId = UUID.randomUUID();
        when(workCenterRepository.findById(workCenterId)).thenReturn(Optional.of(workCenter(workCenterId)));

        OperationsManagementService service = service();
        assertThatThrownBy(() -> service.createDowntime(
                workCenterId,
                new DowntimeCreate("Maintenance", Instant.now().plusSeconds(60), null),
                null
        )).isInstanceOf(BusinessRuleException.class).hasMessageContaining("future");

        verifyNoInteractions(downtimeRepository);
    }

    @Test
    void preventsMoreThanOneOpenDowntimePerWorkCenter() {
        UUID workCenterId = UUID.randomUUID();
        when(workCenterRepository.findById(workCenterId)).thenReturn(Optional.of(workCenter(workCenterId)));
        when(downtimeRepository.existsByWorkCenterIdAndEndedAtIsNull(workCenterId)).thenReturn(true);

        OperationsManagementService service = service();
        assertThatThrownBy(() -> service.createDowntime(
                workCenterId,
                new DowntimeCreate("Breakdown", Instant.now().minusSeconds(60), null),
                null
        )).isInstanceOf(ConflictException.class).hasMessageContaining("already has an open");

        verify(downtimeRepository, never()).saveAndFlush(any());
    }

    private OperationsManagementService service() {
        return new OperationsManagementService(handoverRepository, downtimeRepository, workCenterRepository);
    }

    private WorkCenterEntity workCenter(UUID id) {
        WorkCenterEntity entity = new WorkCenterEntity();
        entity.setId(id);
        entity.setCode("WC-01");
        entity.setName("Cutting");
        return entity;
    }
}
