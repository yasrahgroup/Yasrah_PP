package com.project;

import com.project.modules.finance.application.service.FinanceService;
import com.project.modules.finance.application.service.FinanceService.CreateJournalEntryRequest;
import com.project.modules.finance.application.service.FinanceService.JournalLineRequest;
import com.project.modules.finance.domain.model.ChartOfAccountEntity;
import com.project.modules.finance.domain.model.InvoiceEntity;
import com.project.modules.finance.domain.model.JournalEntryEntity;
import com.project.modules.finance.domain.model.JournalEntryLineEntity;
import com.project.modules.finance.domain.model.PaymentEntity;
import com.project.modules.finance.infrastructure.repository.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.subscriptionmanagement.api.EntitlementPort;
import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class FinanceAccountingPhase10Test {

    @AfterEach
    void cleanup() {
        TenantContext.clear();
    }

    private FinanceService buildService(
            InvoiceRepository invoiceRepo,
            PaymentRepository paymentRepo,
            ChartOfAccountRepository coaRepo,
            JournalEntryRepository jeRepo,
            JournalEntryLineRepository lineRepo
    ) {
        return new FinanceService(
                mock(FinanceSettingsRepository.class),
                invoiceRepo,
                mock(InvoiceItemRepository.class),
                paymentRepo,
                mock(ExpenseRepository.class),
                coaRepo,
                jeRepo,
                lineRepo,
                mock(BankAccountRepository.class),
                mock(BankStatementLineRepository.class),
                mock(CreditDebitNoteRepository.class),
                mock(VatReturnRepository.class),
                mock(ApPaymentRepository.class),
                mock(EntityManager.class),
                (ObjectProvider<EntitlementPort>) null
        );
    }

    @Test
    void unbalancedJournalEntryIsRejected() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        ChartOfAccountRepository coaRepo = mock(ChartOfAccountRepository.class);
        ChartOfAccountEntity cash = new ChartOfAccountEntity();
        cash.setId(UUID.randomUUID());
        cash.setAccountCode("1100");
        cash.setName("Cash");
        cash.setAccountType("ASSET");
        when(coaRepo.findByTenantIdOrderByAccountCodeAsc(tenantId)).thenReturn(List.of(cash));

        FinanceService service = buildService(
                mock(InvoiceRepository.class),
                mock(PaymentRepository.class),
                coaRepo,
                mock(JournalEntryRepository.class),
                mock(JournalEntryLineRepository.class)
        );

        assertThrows(BusinessRuleException.class, () -> service.createJournalEntry(
                new CreateJournalEntryRequest(
                        LocalDate.now(), "MANUAL", null, "Unbalanced",
                        List.of(
                                new JournalLineRequest(cash.getId(), "Dr", new BigDecimal("100.00"), BigDecimal.ZERO),
                                new JournalLineRequest(cash.getId(), "Cr", BigDecimal.ZERO, new BigDecimal("90.00"))
                        )
                ),
                UUID.randomUUID()
        ));
    }

    @Test
    void reconcileFinancialsVerifiesTrialBalanceBalanceSheetAndArSubledger() {
        UUID tenantId = UUID.randomUUID();
        TenantContext.setTenantId(tenantId);

        ChartOfAccountEntity cash = new ChartOfAccountEntity();
        cash.setId(UUID.randomUUID());
        cash.setAccountCode("1100");
        cash.setName("Cash");
        cash.setAccountType("ASSET");

        ChartOfAccountEntity rev = new ChartOfAccountEntity();
        rev.setId(UUID.randomUUID());
        rev.setAccountCode("4000");
        rev.setName("Sales Revenue");
        rev.setAccountType("REVENUE");

        JournalEntryLineEntity l1 = new JournalEntryLineEntity();
        l1.setId(UUID.randomUUID());
        l1.setAccountId(cash.getId());
        l1.setDebit(new BigDecimal("1000.00"));
        l1.setCredit(BigDecimal.ZERO);

        JournalEntryLineEntity l2 = new JournalEntryLineEntity();
        l2.setId(UUID.randomUUID());
        l2.setAccountId(rev.getId());
        l2.setDebit(BigDecimal.ZERO);
        l2.setCredit(new BigDecimal("1000.00"));

        ChartOfAccountRepository coaRepo = mock(ChartOfAccountRepository.class);
        JournalEntryLineRepository lineRepo = mock(JournalEntryLineRepository.class);
        InvoiceRepository invRepo = mock(InvoiceRepository.class);
        PaymentRepository payRepo = mock(PaymentRepository.class);

        when(coaRepo.findByTenantIdOrderByAccountCodeAsc(tenantId)).thenReturn(List.of(cash, rev));
        when(lineRepo.findByTenantIdOrderByIdAsc(tenantId)).thenReturn(List.of(l1, l2));

        UUID invId = UUID.randomUUID();
        InvoiceEntity inv = new InvoiceEntity();
        inv.setId(invId);
        inv.setTotalAmount(new BigDecimal("1000.00"));
        inv.setPaidAmount(new BigDecimal("400.00"));

        PaymentEntity pay = new PaymentEntity();
        pay.setAmount(new BigDecimal("400.00"));

        when(invRepo.findByTenantIdOrderByIssueDateDescCreatedAtDesc(tenantId)).thenReturn(List.of(inv));
        when(payRepo.findByTenantIdAndInvoiceIdOrderByPaymentDateDesc(tenantId, invId)).thenReturn(List.of(pay));

        FinanceService service = buildService(invRepo, payRepo, coaRepo, mock(JournalEntryRepository.class), lineRepo);

        Map<String, Object> report = service.reconcileFinancials();
        assertTrue((Boolean) report.get("trialBalanceBalanced"));
        assertTrue((Boolean) report.get("balanceSheetBalanced"));
        assertTrue((Boolean) report.get("arSubledgerReconciled"));
        assertTrue((Boolean) report.get("fullyReconciled"));
        assertEquals(0, report.get("mismatchedInvoices"));

        // Introduce AR mismatch -> fullyReconciled must become false
        inv.setPaidAmount(new BigDecimal("500.00"));
        Map<String, Object> mismatchReport = service.reconcileFinancials();
        assertFalse((Boolean) mismatchReport.get("arSubledgerReconciled"));
        assertFalse((Boolean) mismatchReport.get("fullyReconciled"));
        assertEquals(1, mismatchReport.get("mismatchedInvoices"));
    }
}
