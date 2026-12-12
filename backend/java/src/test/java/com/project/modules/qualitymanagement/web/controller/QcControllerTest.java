package com.project.modules.qualitymanagement.web.controller;

import com.project.modules.qualitymanagement.application.dto.QcDtos.QcInspectionResponse;
import com.project.modules.qualitymanagement.application.service.QcService;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.when;

class QcControllerTest {

    @Test
    void listAllInspectionsDelegatesToService() {
        QcService qcService = Mockito.mock(QcService.class);
        QcController controller = new QcController(qcService);
        UUID id = UUID.randomUUID();
        when(qcService.listAllInspections()).thenReturn(List.of(
                new QcInspectionResponse(id, UUID.randomUUID(), UUID.randomUUID(), 10, 9, 1, "Edge chip", Instant.now(), 9)
        ));

        List<QcInspectionResponse> result = controller.listAllInspections();

        assertEquals(1, result.size());
        assertEquals(id, result.get(0).id());
        assertEquals(9, result.get(0).approvedQty());
    }
}
