package com.project;

import com.project.modules.procurement.domain.exception.InvalidPurchaseOrderStateException;
import com.project.modules.procurement.domain.model.PurchaseOrderEntity;
import com.project.modules.procurement.domain.model.PurchaseOrderItemEntity;
import com.project.modules.procurement.domain.model.PurchaseOrderStatus;
import com.project.modules.procurement.domain.service.PurchaseOrderDomainService;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProcurementDomainServiceTest {

    private final PurchaseOrderDomainService domainService = new PurchaseOrderDomainService();

    @Test
    void calculatesTotalAmountFromLineItems() {
        PurchaseOrderItemEntity item1 = new PurchaseOrderItemEntity();
        item1.setOrderedQty(new BigDecimal("10.000"));
        item1.setUnitPrice(new BigDecimal("25.50"));

        PurchaseOrderItemEntity item2 = new PurchaseOrderItemEntity();
        item2.setOrderedQty(new BigDecimal("2.500"));
        item2.setUnitPrice(new BigDecimal("40.00"));

        BigDecimal total = domainService.calculateTotalAmount(List.of(item1, item2));
        assertThat(total).isEqualByComparingTo("355.00");
    }

    @Test
    void enforcesValidLifecycleTransitions() {
        PurchaseOrderEntity po = new PurchaseOrderEntity();
        PurchaseOrderItemEntity item = new PurchaseOrderItemEntity();
        item.setMaterialCode("GLASS-6MM");
        item.setDescription("6mm Clear Float");
        item.setOrderedQty(new BigDecimal("100.000"));
        item.setUnitPrice(new BigDecimal("12.00"));
        po.addItem(item);

        domainService.submit(po);
        assertThat(po.getStatus()).isEqualTo(PurchaseOrderStatus.SUBMITTED);

        UUID approver = UUID.randomUUID();
        domainService.approve(po, approver);
        assertThat(po.getStatus()).isEqualTo(PurchaseOrderStatus.APPROVED);
        assertThat(po.getApprovedBy()).isEqualTo(approver);

        domainService.markReceived(po);
        assertThat(po.getStatus()).isEqualTo(PurchaseOrderStatus.RECEIVED);
        assertThat(item.getReceivedQty()).isEqualByComparingTo("100.000");

        assertThatThrownBy(() -> domainService.cancel(po))
                .isInstanceOf(InvalidPurchaseOrderStateException.class);
    }

    @Test
    void rejectsApproveBeforeSubmit() {
        PurchaseOrderEntity po = new PurchaseOrderEntity();
        assertThatThrownBy(() -> domainService.approve(po, UUID.randomUUID()))
                .isInstanceOf(InvalidPurchaseOrderStateException.class);
    }
}
