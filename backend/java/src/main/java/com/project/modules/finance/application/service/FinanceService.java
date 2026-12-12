package com.project.modules.finance.application.service;

import com.project.modules.finance.domain.model.*;
import com.project.modules.finance.infrastructure.repository.*;
import com.project.modules.platformsettings.domain.exception.BusinessRuleException;
import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.EntityManager;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Year;
import java.util.*;

@Service
public class FinanceService {

    private static final BigDecimal HUNDRED = new BigDecimal("100");
    private static final BigDecimal DEFAULT_VAT_RATE = new BigDecimal("5.00");

    public record UpdateSettingsRequest(
            String trnNumber,
            String defaultCurrency,
            BigDecimal vatRate,
            String countryCode,
            String taxCode,
            String invoicePrefix,
            Integer paymentTermsDays) {
        public UpdateSettingsRequest(String trnNumber, String defaultCurrency, BigDecimal vatRate, String invoicePrefix,
                Integer paymentTermsDays) {
            this(trnNumber, defaultCurrency, vatRate, null, null, invoicePrefix, paymentTermsDays);
        }
    }

    public record InvoiceItemRequest(
            String description,
            BigDecimal quantity,
            BigDecimal unitPrice) {
    }

    public record CreateInvoiceRequest(
            UUID customerId,
            String customerName,
            String customerTrn,
            UUID projectId,
            UUID salesOrderId,
            LocalDate issueDate,
            LocalDate dueDate,
            String currency,
            String taxTreatment,
            String countryCode,
            String taxCode,
            String notes,
            List<InvoiceItemRequest> items) {
        public CreateInvoiceRequest(
                UUID customerId, String customerName, String customerTrn, UUID projectId, UUID salesOrderId,
                LocalDate issueDate, LocalDate dueDate, String currency, String taxTreatment, String notes,
                List<InvoiceItemRequest> items) {
            this(customerId, customerName, customerTrn, projectId, salesOrderId, issueDate, dueDate, currency,
                    taxTreatment, null, null, notes, items);
        }
    }

    public record InvoiceItemView(
            UUID id,
            String description,
            BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal vatRate,
            BigDecimal vatAmount,
            BigDecimal lineTotal) {
    }

    public record InvoiceView(
            UUID id,
            String invoiceNo,
            UUID customerId,
            String customerName,
            String customerTrn,
            UUID projectId,
            UUID salesOrderId,
            LocalDate issueDate,
            LocalDate dueDate,
            String currency,
            String taxTreatment,
            String countryCode,
            String taxCode,
            BigDecimal vatRate,
            BigDecimal subtotal,
            BigDecimal vatAmount,
            BigDecimal totalAmount,
            BigDecimal paidAmount,
            BigDecimal balanceDue,
            String status,
            String notes,
            Instant createdAt,
            List<InvoiceItemView> items) {
    }

    public record RecordPaymentRequest(
            BigDecimal amount,
            LocalDate paymentDate,
            String paymentMethod,
            String referenceNo,
            String notes) {
    }

    public record CreateExpenseRequest(
            String category,
            String vendorName,
            String vendorTrn,
            UUID projectId,
            LocalDate expenseDate,
            String currency,
            BigDecimal amountExclVat,
            BigDecimal vatRate,
            String countryCode,
            String taxCode,
            String notes) {
        public CreateExpenseRequest(
                String category, String vendorName, String vendorTrn, UUID projectId, LocalDate expenseDate,
                String currency, BigDecimal amountExclVat, BigDecimal vatRate, String notes) {
            this(category, vendorName, vendorTrn, projectId, expenseDate, currency, amountExclVat, vatRate, null, null,
                    notes);
        }
    }

    public record VatReturnSummary(
            String currency,
            String countryCode,
            String taxCode,
            String trnNumber,
            LocalDate periodFrom,
            LocalDate periodTo,
            BigDecimal standardRatedSupplies,
            BigDecimal zeroRatedOrExemptSupplies,
            BigDecimal outputVat,
            BigDecimal standardRatedExpenses,
            BigDecimal recoverableInputVat,
            BigDecimal netVatPayable) {
    }

    public record CreateAccountRequest(
            String accountCode,
            String name,
            String accountType,
            String subType,
            UUID parentId) {
    }

    public record JournalLineRequest(
            UUID accountId,
            String description,
            BigDecimal debit,
            BigDecimal credit) {
    }

    public record CreateJournalEntryRequest(
            LocalDate entryDate,
            String referenceType,
            UUID referenceId,
            String description,
            List<JournalLineRequest> lines) {
    }

    public record JournalLineView(
            UUID id,
            UUID accountId,
            String accountCode,
            String accountName,
            String description,
            BigDecimal debit,
            BigDecimal credit) {
    }

    public record JournalEntryView(
            UUID id,
            String entryNo,
            LocalDate entryDate,
            String referenceType,
            UUID referenceId,
            String description,
            String status,
            BigDecimal totalDebit,
            BigDecimal totalCredit,
            Instant createdAt,
            List<JournalLineView> lines) {
    }

    public record CreateBankAccountRequest(
            String accountName,
            String bankName,
            String accountNumber,
            String currency,
            UUID glAccountId,
            BigDecimal openingBalance) {
    }

    public record AddBankStatementLineRequest(
            LocalDate statementDate,
            String description,
            String referenceNo,
            BigDecimal amount,
            String lineType) {
    }

    public record CreateCreditDebitNoteRequest(
            String noteType,
            String partyType,
            UUID partyId,
            String partyName,
            UUID invoiceId,
            LocalDate issueDate,
            String currency,
            String taxCode,
            BigDecimal subtotal,
            String reason) {
    }

    private final FinanceSettingsRepository settingsRepository;
    private final InvoiceRepository invoiceRepository;
    private final InvoiceItemRepository invoiceItemRepository;
    private final PaymentRepository paymentRepository;
    private final ExpenseRepository expenseRepository;
    private final ChartOfAccountRepository coaRepository;
    private final JournalEntryRepository journalEntryRepository;
    private final JournalEntryLineRepository journalEntryLineRepository;
    private final BankAccountRepository bankAccountRepository;
    private final BankStatementLineRepository bankStatementLineRepository;
    private final CreditDebitNoteRepository creditDebitNoteRepository;
    private final VatReturnRepository vatReturnRepository;
    private final ApPaymentRepository apPaymentRepository;
    private final EntityManager entityManager;
    private final com.project.modules.subscriptionmanagement.api.EntitlementPort entitlementPort;

    public FinanceService(
            FinanceSettingsRepository settingsRepository,
            InvoiceRepository invoiceRepository,
            InvoiceItemRepository invoiceItemRepository,
            PaymentRepository paymentRepository,
            ExpenseRepository expenseRepository,
            ChartOfAccountRepository coaRepository,
            JournalEntryRepository journalEntryRepository,
            JournalEntryLineRepository journalEntryLineRepository,
            BankAccountRepository bankAccountRepository,
            BankStatementLineRepository bankStatementLineRepository,
            CreditDebitNoteRepository creditDebitNoteRepository,
            VatReturnRepository vatReturnRepository,
            ApPaymentRepository apPaymentRepository,
            EntityManager entityManager,
            org.springframework.beans.factory.ObjectProvider<com.project.modules.subscriptionmanagement.api.EntitlementPort> entitlementPortProvider) {
        this.settingsRepository = settingsRepository;
        this.invoiceRepository = invoiceRepository;
        this.invoiceItemRepository = invoiceItemRepository;
        this.paymentRepository = paymentRepository;
        this.expenseRepository = expenseRepository;
        this.coaRepository = coaRepository;
        this.journalEntryRepository = journalEntryRepository;
        this.journalEntryLineRepository = journalEntryLineRepository;
        this.bankAccountRepository = bankAccountRepository;
        this.bankStatementLineRepository = bankStatementLineRepository;
        this.creditDebitNoteRepository = creditDebitNoteRepository;
        this.vatReturnRepository = vatReturnRepository;
        this.apPaymentRepository = apPaymentRepository;
        this.entityManager = entityManager;
        this.entitlementPort = entitlementPortProvider != null ? entitlementPortProvider.getIfAvailable() : null;
    }

    // ============ SETTINGS & COUNTRY-CONFIGURABLE TAX ============

    @Transactional
    public FinanceSettingsEntity getOrCreateSettings() {
        UUID tenantId = TenantContext.currentOrDefault();
        return settingsRepository.findById(tenantId).orElseGet(() -> {
            FinanceSettingsEntity s = new FinanceSettingsEntity();
            s.setTenantId(tenantId);
            s.setDefaultCurrency("AED");
            s.setCountryCode("AE");
            s.setTaxCode("VAT_5");
            s.setVatRate(DEFAULT_VAT_RATE);
            s.setInvoicePrefix("TAX-INV-");
            s.setPaymentTermsDays(30);
            return settingsRepository.saveAndFlush(s);
        });
    }

    @Transactional
    public FinanceSettingsEntity updateSettings(UpdateSettingsRequest req) {
        FinanceSettingsEntity s = getOrCreateSettings();
        if (req.trnNumber() != null)
            s.setTrnNumber(req.trnNumber().trim());
        if (req.defaultCurrency() != null && !req.defaultCurrency().isBlank()) {
            s.setDefaultCurrency(req.defaultCurrency().trim().toUpperCase());
        }
        if (req.countryCode() != null && !req.countryCode().isBlank()) {
            s.setCountryCode(req.countryCode().trim().toUpperCase());
        }
        if (req.taxCode() != null && !req.taxCode().isBlank()) {
            s.setTaxCode(req.taxCode().trim().toUpperCase());
            BigDecimal configuredRate = lookupTaxRate(s.getTenantId(), s.getTaxCode());
            if (configuredRate != null && req.vatRate() == null) {
                s.setVatRate(configuredRate);
            }
        }
        if (req.vatRate() != null && req.vatRate().compareTo(BigDecimal.ZERO) >= 0) {
            s.setVatRate(req.vatRate());
        }
        if (req.invoicePrefix() != null && !req.invoicePrefix().isBlank()) {
            s.setInvoicePrefix(req.invoicePrefix().trim());
        }
        if (req.paymentTermsDays() != null && req.paymentTermsDays() >= 0) {
            s.setPaymentTermsDays(req.paymentTermsDays());
        }
        return settingsRepository.saveAndFlush(s);
    }

    @SuppressWarnings("unchecked")
    private BigDecimal lookupTaxRate(UUID tenantId, String taxCode) {
        if (taxCode == null || taxCode.isBlank())
            return null;
        try {
            List<Object> rows = entityManager.createNativeQuery(
                    "SELECT rate_percent FROM tax_configurations WHERE tenant_id = :tid AND tax_code = :code AND active = true")
                    .setParameter("tid", tenantId).setParameter("code", taxCode.trim().toUpperCase()).getResultList();
            if (!rows.isEmpty() && rows.get(0) instanceof Number n) {
                return BigDecimal.valueOf(n.doubleValue()).setScale(2, RoundingMode.HALF_UP);
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private BigDecimal resolveTaxRate(UUID tenantId, FinanceSettingsEntity settings, String taxCode,
            String taxTreatment) {
        if ("ZERO_RATED".equalsIgnoreCase(taxTreatment) || "EXEMPT".equalsIgnoreCase(taxTreatment)
                || "REVERSE_CHARGE".equalsIgnoreCase(taxTreatment)) {
            return BigDecimal.ZERO;
        }
        if (taxCode != null && !taxCode.isBlank()) {
            BigDecimal rate = lookupTaxRate(tenantId, taxCode);
            if (rate != null)
                return rate;
        }
        BigDecimal settingsTaxRate = lookupTaxRate(tenantId, settings.getTaxCode());
        return settingsTaxRate != null ? settingsTaxRate : settings.getVatRate();
    }

    // ============ SUMMARY ============

    @Transactional
    public Map<String, Object> getFinanceSummary() {
        UUID tenantId = TenantContext.currentOrDefault();
        FinanceSettingsEntity settings = getOrCreateSettings();
        ensureDefaultCoa(tenantId);
        List<InvoiceEntity> invoices = invoiceRepository.findByTenantIdOrderByIssueDateDescCreatedAtDesc(tenantId);
        List<ExpenseEntity> expenses = expenseRepository.findByTenantIdOrderByExpenseDateDescCreatedAtDesc(tenantId);

        BigDecimal totalInvoiced = BigDecimal.ZERO;
        BigDecimal totalCollected = BigDecimal.ZERO;
        BigDecimal outputVat = BigDecimal.ZERO;
        long overdueCount = 0;
        LocalDate today = LocalDate.now();

        for (InvoiceEntity inv : invoices) {
            if ("CANCELLED".equals(inv.getStatus()))
                continue;
            totalInvoiced = totalInvoiced.add(inv.getTotalAmount());
            totalCollected = totalCollected.add(inv.getPaidAmount());
            if (!"DRAFT".equals(inv.getStatus())) {
                outputVat = outputVat.add(inv.getVatAmount());
            }
            if (!"PAID".equals(inv.getStatus()) && inv.getDueDate().isBefore(today)) {
                overdueCount++;
            }
        }

        BigDecimal totalExpenses = BigDecimal.ZERO;
        BigDecimal inputVat = BigDecimal.ZERO;
        for (ExpenseEntity exp : expenses) {
            if ("CANCELLED".equals(exp.getStatus()))
                continue;
            totalExpenses = totalExpenses.add(exp.getTotalAmount());
            inputVat = inputVat.add(exp.getVatAmount());
        }

        List<Map<String, Object>> apInvoices = listApInvoices();
        BigDecimal totalPayable = BigDecimal.ZERO;
        for (Map<String, Object> ap : apInvoices) {
            totalPayable = totalPayable.add((BigDecimal) ap.get("balanceDue"));
        }

        BigDecimal totalOutstanding = totalInvoiced.subtract(totalCollected).max(BigDecimal.ZERO);
        BigDecimal netVatPayable = outputVat.subtract(inputVat);

        return Map.ofEntries(
                Map.entry("tenant_id", tenantId),
                Map.entry("currency", settings.getDefaultCurrency()),
                Map.entry("country_code", settings.getCountryCode()),
                Map.entry("tax_code", settings.getTaxCode()),
                Map.entry("vat_rate", settings.getVatRate()),
                Map.entry("trn_number", settings.getTrnNumber() != null ? settings.getTrnNumber() : ""),
                Map.entry("total_invoiced", totalInvoiced),
                Map.entry("total_collected", totalCollected),
                Map.entry("total_outstanding", totalOutstanding),
                Map.entry("total_payable", totalPayable),
                Map.entry("total_expenses", totalExpenses),
                Map.entry("output_vat", outputVat),
                Map.entry("input_vat", inputVat),
                Map.entry("net_vat_payable", netVatPayable),
                Map.entry("invoice_count", invoices.size()),
                Map.entry("overdue_count", overdueCount));
    }

    // ============ INVOICES & AR ============

    @Transactional(readOnly = true)
    public List<InvoiceView> listInvoices(String status) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<InvoiceEntity> list = (status != null && !status.isBlank())
                ? invoiceRepository.findByTenantIdAndStatusOrderByIssueDateDescCreatedAtDesc(tenantId,
                        status.trim().toUpperCase())
                : invoiceRepository.findByTenantIdOrderByIssueDateDescCreatedAtDesc(tenantId);
        return list.stream().map(this::toInvoiceView).toList();
    }

    @Transactional(readOnly = true)
    public InvoiceView getInvoice(UUID id) {
        UUID tenantId = TenantContext.currentOrDefault();
        InvoiceEntity inv = invoiceRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice not found"));
        return toInvoiceView(inv);
    }

    @Transactional
    public InvoiceView createInvoice(CreateInvoiceRequest req, UUID actorId) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (req.customerId() == null) {
            throw new BusinessRuleException("Customer ID is required");
        }
        if (req.items() == null || req.items().isEmpty()) {
            throw new BusinessRuleException("Invoice must contain at least one line item");
        }

        FinanceSettingsEntity settings = getOrCreateSettings();
        String treatment = (req.taxTreatment() != null && !req.taxTreatment().isBlank())
                ? req.taxTreatment().trim().toUpperCase()
                : "STANDARD";
        String taxCode = (req.taxCode() != null && !req.taxCode().isBlank())
                ? req.taxCode().trim().toUpperCase()
                : settings.getTaxCode();
        String countryCode = (req.countryCode() != null && !req.countryCode().isBlank())
                ? req.countryCode().trim().toUpperCase()
                : settings.getCountryCode();
        BigDecimal effectiveVatRate = resolveTaxRate(tenantId, settings, taxCode, treatment);

        LocalDate issueDate = req.issueDate() != null ? req.issueDate() : LocalDate.now();
        LocalDate dueDate = req.dueDate() != null ? req.dueDate() : issueDate.plusDays(settings.getPaymentTermsDays());

        InvoiceEntity inv = new InvoiceEntity();
        inv.setTenantId(tenantId);
        inv.setInvoiceNo(settings.getInvoicePrefix() + Year.now().getValue() + "-"
                + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        if (entitlementPort != null) {
            entitlementPort.consumeQuota(tenantId, "FINANCE_INVOICES",
                    "finance-invoice:" + inv.getInvoiceNo(), "FINANCE_INVOICE");
        }
        inv.setCustomerId(req.customerId());
        inv.setCustomerName(req.customerName());
        inv.setCustomerTrn(req.customerTrn());
        inv.setProjectId(req.projectId());
        inv.setSalesOrderId(req.salesOrderId());
        inv.setIssueDate(issueDate);
        inv.setDueDate(dueDate);
        inv.setCurrency(req.currency() != null && !req.currency().isBlank() ? req.currency().trim().toUpperCase()
                : settings.getDefaultCurrency());
        inv.setTaxTreatment(treatment);
        inv.setCountryCode(countryCode);
        inv.setTaxCode(taxCode);
        inv.setVatRate(effectiveVatRate);
        inv.setStatus("ISSUED");
        inv.setNotes(req.notes());
        inv.setCreatedBy(actorId);

        BigDecimal subtotal = BigDecimal.ZERO;
        BigDecimal vatTotal = BigDecimal.ZERO;
        for (InvoiceItemRequest item : req.items()) {
            BigDecimal qty = item.quantity() != null ? item.quantity() : BigDecimal.ONE;
            BigDecimal price = item.unitPrice() != null ? item.unitPrice() : BigDecimal.ZERO;
            BigDecimal lineNet = qty.multiply(price).setScale(2, RoundingMode.HALF_UP);
            BigDecimal lineVat = lineNet.multiply(effectiveVatRate).divide(HUNDRED, 2, RoundingMode.HALF_UP);
            subtotal = subtotal.add(lineNet);
            vatTotal = vatTotal.add(lineVat);
        }

        inv.setSubtotal(subtotal);
        inv.setVatAmount(vatTotal);
        inv.setTotalAmount(subtotal.add(vatTotal));
        inv.setPaidAmount(BigDecimal.ZERO);

        InvoiceEntity saved = invoiceRepository.saveAndFlush(inv);

        for (InvoiceItemRequest item : req.items()) {
            BigDecimal qty = item.quantity() != null ? item.quantity() : BigDecimal.ONE;
            BigDecimal price = item.unitPrice() != null ? item.unitPrice() : BigDecimal.ZERO;
            BigDecimal lineNet = qty.multiply(price).setScale(2, RoundingMode.HALF_UP);
            BigDecimal lineVat = lineNet.multiply(effectiveVatRate).divide(HUNDRED, 2, RoundingMode.HALF_UP);

            InvoiceItemEntity line = new InvoiceItemEntity();
            line.setTenantId(tenantId);
            line.setInvoiceId(saved.getId());
            line.setDescription(item.description() != null ? item.description() : "Glass Fabrication & Supply");
            line.setQuantity(qty);
            line.setUnitPrice(price);
            line.setVatRate(effectiveVatRate);
            line.setVatAmount(lineVat);
            line.setLineTotal(lineNet.add(lineVat));
            invoiceItemRepository.save(line);
        }
        invoiceItemRepository.flush();

        // Auto-post GL Journal Entry: DR Accounts Receivable, CR Sales Revenue, CR
        // Output VAT
        postInvoiceJournal(tenantId, saved, actorId);

        return toInvoiceView(saved);
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public InvoiceView createInvoiceFromSalesOrder(UUID salesOrderId, UUID actorId) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<Object[]> rows = entityManager.createNativeQuery(
                "SELECT so.customer_id, c.name, c.trn_number, so.project_id, so.sales_order_no, so.currency_code, so.subtotal, so.tax_percent "
                        +
                        "FROM sales_orders so JOIN customers c ON c.id = so.customer_id " +
                        "WHERE so.id = :soId AND so.tenant_id = :tid")
                .setParameter("soId", salesOrderId).setParameter("tid", tenantId).getResultList();
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Sales order not found: " + salesOrderId);
        }
        Object[] row = rows.get(0);
        UUID customerId = (UUID) row[0];
        String customerName = (String) row[1];
        String customerTrn = (String) row[2];
        UUID projectId = (UUID) row[3];
        String soNo = (String) row[4];
        String currency = (String) row[5];
        BigDecimal subtotal = row[6] instanceof Number n ? BigDecimal.valueOf(n.doubleValue()) : BigDecimal.ZERO;

        return createInvoice(new CreateInvoiceRequest(
                customerId,
                customerName,
                customerTrn,
                projectId,
                salesOrderId,
                LocalDate.now(),
                null,
                currency,
                "STANDARD",
                null,
                null,
                "Generated from Sales Order " + soNo,
                List.of(new InvoiceItemRequest("Sales Order " + soNo + " - Glass Supply & Fabrication", BigDecimal.ONE,
                        subtotal))),
                actorId);
    }

    @Transactional
    public InvoiceView updateInvoiceStatus(UUID id, String status) {
        UUID tenantId = TenantContext.currentOrDefault();
        InvoiceEntity inv = invoiceRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice not found"));
        inv.setStatus(status.trim().toUpperCase());
        return toInvoiceView(invoiceRepository.saveAndFlush(inv));
    }

    @Transactional(readOnly = true)
    public List<PaymentEntity> listPayments(UUID invoiceId) {
        UUID tenantId = TenantContext.currentOrDefault();
        return invoiceId != null
                ? paymentRepository.findByTenantIdAndInvoiceIdOrderByPaymentDateDesc(tenantId, invoiceId)
                : paymentRepository.findByTenantIdOrderByPaymentDateDesc(tenantId);
    }

    @Transactional
    public PaymentEntity recordPayment(UUID invoiceId, RecordPaymentRequest req, UUID actorId) {
        UUID tenantId = TenantContext.currentOrDefault();
        InvoiceEntity inv = invoiceRepository.findByIdAndTenantId(invoiceId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Invoice not found"));
        if ("CANCELLED".equals(inv.getStatus())) {
            throw new BusinessRuleException("Cannot record payment on a cancelled invoice");
        }
        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessRuleException("Payment amount must be positive");
        }

        PaymentEntity payment = new PaymentEntity();
        payment.setTenantId(tenantId);
        payment.setPaymentNo(
                "PAY-" + Year.now().getValue() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        payment.setInvoiceId(invoiceId);
        payment.setAmount(req.amount().setScale(2, RoundingMode.HALF_UP));
        payment.setPaymentDate(req.paymentDate() != null ? req.paymentDate() : LocalDate.now());
        payment.setPaymentMethod(req.paymentMethod() != null && !req.paymentMethod().isBlank()
                ? req.paymentMethod().trim().toUpperCase()
                : "BANK_TRANSFER");
        payment.setReferenceNo(req.referenceNo());
        payment.setNotes(req.notes());
        payment.setRecordedBy(actorId);

        PaymentEntity saved = paymentRepository.saveAndFlush(payment);

        BigDecimal newPaid = inv.getPaidAmount().add(saved.getAmount());
        inv.setPaidAmount(newPaid);
        if (newPaid.compareTo(inv.getTotalAmount()) >= 0) {
            inv.setStatus("PAID");
        } else {
            inv.setStatus("PARTIALLY_PAID");
        }
        invoiceRepository.saveAndFlush(inv);

        // Auto-post GL Journal Entry: DR Cash & Bank, CR Accounts Receivable
        postPaymentJournal(tenantId, inv, saved, actorId);

        return saved;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getArAging() {
        UUID tenantId = TenantContext.currentOrDefault();
        LocalDate today = LocalDate.now();
        List<InvoiceEntity> invoices = invoiceRepository.findByTenantIdOrderByIssueDateDescCreatedAtDesc(tenantId);
        List<Map<String, Object>> aging = new ArrayList<>();
        for (InvoiceEntity inv : invoices) {
            if ("CANCELLED".equals(inv.getStatus()) || "PAID".equals(inv.getStatus()))
                continue;
            BigDecimal balance = inv.getTotalAmount().subtract(inv.getPaidAmount()).max(BigDecimal.ZERO);
            if (balance.compareTo(BigDecimal.ZERO) <= 0)
                continue;
            long daysOverdue = java.time.temporal.ChronoUnit.DAYS.between(inv.getDueDate(), today);
            String bucket = daysOverdue <= 0 ? "CURRENT"
                    : daysOverdue <= 30 ? "1_30_DAYS"
                            : daysOverdue <= 60 ? "31_60_DAYS"
                                    : daysOverdue <= 90 ? "61_90_DAYS"
                                            : "OVER_90_DAYS";
            aging.add(Map.of(
                    "invoiceId", inv.getId(),
                    "invoiceNo", inv.getInvoiceNo(),
                    "customerName", inv.getCustomerName() != null ? inv.getCustomerName() : "",
                    "dueDate", inv.getDueDate(),
                    "totalAmount", inv.getTotalAmount(),
                    "balanceDue", balance,
                    "daysOverdue", Math.max(0, daysOverdue),
                    "bucket", bucket));
        }
        return aging;
    }

    // ============ EXPENSES ============

    @Transactional(readOnly = true)
    public List<ExpenseEntity> listExpenses() {
        return expenseRepository.findByTenantIdOrderByExpenseDateDescCreatedAtDesc(TenantContext.currentOrDefault());
    }

    @Transactional
    public ExpenseEntity createExpense(CreateExpenseRequest req, UUID actorId) {
        UUID tenantId = TenantContext.currentOrDefault();
        FinanceSettingsEntity settings = getOrCreateSettings();

        String taxCode = (req.taxCode() != null && !req.taxCode().isBlank())
                ? req.taxCode().trim().toUpperCase()
                : settings.getTaxCode();
        String countryCode = (req.countryCode() != null && !req.countryCode().isBlank())
                ? req.countryCode().trim().toUpperCase()
                : settings.getCountryCode();
        BigDecimal net = req.amountExclVat() != null ? req.amountExclVat().setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        BigDecimal vatRate = req.vatRate() != null ? req.vatRate()
                : resolveTaxRate(tenantId, settings, taxCode, "STANDARD");
        BigDecimal vatAmt = net.multiply(vatRate).divide(HUNDRED, 2, RoundingMode.HALF_UP);

        ExpenseEntity exp = new ExpenseEntity();
        exp.setTenantId(tenantId);
        exp.setExpenseNo(
                "EXP-" + Year.now().getValue() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        exp.setCategory(req.category() != null && !req.category().isBlank() ? req.category().trim().toUpperCase()
                : "OPERATING");
        exp.setVendorName(req.vendorName() != null ? req.vendorName().trim() : "General Supplier");
        exp.setVendorTrn(req.vendorTrn());
        exp.setProjectId(req.projectId());
        exp.setExpenseDate(req.expenseDate() != null ? req.expenseDate() : LocalDate.now());
        exp.setCurrency(req.currency() != null && !req.currency().isBlank() ? req.currency().trim().toUpperCase()
                : settings.getDefaultCurrency());
        exp.setCountryCode(countryCode);
        exp.setTaxCode(taxCode);
        exp.setAmountExclVat(net);
        exp.setVatRate(vatRate);
        exp.setVatAmount(vatAmt);
        exp.setTotalAmount(net.add(vatAmt));
        exp.setStatus("RECORDED");
        exp.setNotes(req.notes());
        exp.setCreatedBy(actorId);
        ExpenseEntity saved = expenseRepository.saveAndFlush(exp);

        // Auto-post GL Journal Entry: DR Operating Expense, DR Input VAT, CR Accounts
        // Payable
        postExpenseJournal(tenantId, saved, actorId);
        return saved;
    }

    // ============ VAT RETURNS ============

    @Transactional
    public VatReturnSummary getVatReturnSummary(LocalDate from, LocalDate to) {
        UUID tenantId = TenantContext.currentOrDefault();
        FinanceSettingsEntity settings = getOrCreateSettings();
        LocalDate start = from != null ? from : LocalDate.now().withDayOfMonth(1);
        LocalDate end = to != null ? to : LocalDate.now();

        BigDecimal standardSupplies = BigDecimal.ZERO;
        BigDecimal zeroOrExempt = BigDecimal.ZERO;
        BigDecimal outputVat = BigDecimal.ZERO;

        for (InvoiceEntity inv : invoiceRepository.findByTenantIdOrderByIssueDateDescCreatedAtDesc(tenantId)) {
            if ("CANCELLED".equals(inv.getStatus()) || "DRAFT".equals(inv.getStatus()))
                continue;
            if (inv.getIssueDate().isBefore(start) || inv.getIssueDate().isAfter(end))
                continue;
            if (inv.getVatAmount().compareTo(BigDecimal.ZERO) > 0 || "STANDARD".equals(inv.getTaxTreatment())
                    || "STANDARD_5".equals(inv.getTaxTreatment())) {
                standardSupplies = standardSupplies.add(inv.getSubtotal());
                outputVat = outputVat.add(inv.getVatAmount());
            } else {
                zeroOrExempt = zeroOrExempt.add(inv.getSubtotal());
            }
        }

        BigDecimal standardExpenses = BigDecimal.ZERO;
        BigDecimal inputVat = BigDecimal.ZERO;
        for (ExpenseEntity exp : expenseRepository.findByTenantIdOrderByExpenseDateDescCreatedAtDesc(tenantId)) {
            if ("CANCELLED".equals(exp.getStatus()))
                continue;
            if (exp.getExpenseDate().isBefore(start) || exp.getExpenseDate().isAfter(end))
                continue;
            standardExpenses = standardExpenses.add(exp.getAmountExclVat());
            inputVat = inputVat.add(exp.getVatAmount());
        }

        return new VatReturnSummary(
                settings.getDefaultCurrency(),
                settings.getCountryCode(),
                settings.getTaxCode(),
                settings.getTrnNumber(),
                start,
                end,
                standardSupplies,
                zeroOrExempt,
                outputVat,
                standardExpenses,
                inputVat,
                outputVat.subtract(inputVat));
    }

    @Transactional(readOnly = true)
    public List<VatReturnEntity> listVatReturns() {
        return vatReturnRepository.findByTenantIdOrderByPeriodToDescCreatedAtDesc(TenantContext.currentOrDefault());
    }

    @Transactional
    public VatReturnEntity fileVatReturn(LocalDate from, LocalDate to, UUID actorId) {
        UUID tenantId = TenantContext.currentOrDefault();
        VatReturnSummary summary = getVatReturnSummary(from, to);
        VatReturnEntity vr = new VatReturnEntity();
        vr.setTenantId(tenantId);
        vr.setReturnNo(
                "VAT-" + Year.now().getValue() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        vr.setPeriodFrom(summary.periodFrom());
        vr.setPeriodTo(summary.periodTo());
        vr.setCountryCode(summary.countryCode());
        vr.setTaxCode(summary.taxCode());
        vr.setTotalSales(summary.standardRatedSupplies().add(summary.zeroRatedOrExemptSupplies()));
        vr.setOutputVat(summary.outputVat());
        vr.setTotalPurchases(summary.standardRatedExpenses());
        vr.setInputVat(summary.recoverableInputVat());
        vr.setNetVatPayable(summary.netVatPayable());
        vr.setStatus("FILED");
        vr.setFiledAt(Instant.now());
        vr.setCreatedBy(actorId);
        return vatReturnRepository.saveAndFlush(vr);
    }

    // ============ CHART OF ACCOUNTS ============

    @Transactional
    public List<ChartOfAccountEntity> ensureDefaultCoa(UUID tenantId) {
        List<ChartOfAccountEntity> existing = coaRepository.findByTenantIdOrderByAccountCodeAsc(tenantId);
        if (!existing.isEmpty())
            return existing;

        List<Object[]> defaults = List.of(
                new Object[] { "1000", "Cash & Bank", "ASSET", "CASH_BANK" },
                new Object[] { "1100", "Accounts Receivable", "ASSET", "ACCOUNTS_RECEIVABLE" },
                new Object[] { "1200", "Raw Material & Glass Inventory", "ASSET", "INVENTORY" },
                new Object[] { "1300", "Input VAT Recoverable", "ASSET", "INPUT_VAT" },
                new Object[] { "2000", "Accounts Payable", "LIABILITY", "ACCOUNTS_PAYABLE" },
                new Object[] { "2100", "Output VAT Payable", "LIABILITY", "OUTPUT_VAT" },
                new Object[] { "3000", "Retained Earnings & Capital", "EQUITY", "RETAINED_EARNINGS" },
                new Object[] { "4000", "Glass Sales & Fabrication Revenue", "REVENUE", "SALES_REVENUE" },
                new Object[] { "5000", "Cost of Goods Sold", "EXPENSE", "COGS" },
                new Object[] { "6000", "Operating & Administrative Expenses", "EXPENSE", "OPERATING_EXPENSE" });
        List<ChartOfAccountEntity> created = new ArrayList<>();
        for (Object[] row : defaults) {
            ChartOfAccountEntity acc = new ChartOfAccountEntity();
            acc.setTenantId(tenantId);
            acc.setAccountCode((String) row[0]);
            acc.setName((String) row[1]);
            acc.setAccountType((String) row[2]);
            acc.setSubType((String) row[3]);
            acc.setSystemAccount(true);
            acc.setActive(true);
            created.add(coaRepository.save(acc));
        }
        coaRepository.flush();
        return created;
    }

    @Transactional
    public List<ChartOfAccountEntity> listAccounts() {
        return ensureDefaultCoa(TenantContext.currentOrDefault());
    }

    @Transactional
    public ChartOfAccountEntity createAccount(CreateAccountRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        if (req.accountCode() == null || req.accountCode().isBlank() || req.name() == null || req.name().isBlank()) {
            throw new BusinessRuleException("Account code and name are required");
        }
        String code = req.accountCode().trim().toUpperCase();
        if (coaRepository.findByTenantIdAndAccountCode(tenantId, code).isPresent()) {
            throw new BusinessRuleException("Account code already exists: " + code);
        }
        ChartOfAccountEntity acc = new ChartOfAccountEntity();
        acc.setTenantId(tenantId);
        acc.setAccountCode(code);
        acc.setName(req.name().trim());
        acc.setAccountType(req.accountType().trim().toUpperCase());
        acc.setSubType(req.subType() != null ? req.subType().trim().toUpperCase() : null);
        acc.setParentId(req.parentId());
        acc.setSystemAccount(false);
        acc.setActive(true);
        return coaRepository.saveAndFlush(acc);
    }

    // ============ JOURNAL ENTRIES & GENERAL LEDGER ============

    @Transactional(readOnly = true)
    public List<JournalEntryView> listJournalEntries() {
        UUID tenantId = TenantContext.currentOrDefault();
        Map<UUID, ChartOfAccountEntity> accountMap = new HashMap<>();
        coaRepository.findByTenantIdOrderByAccountCodeAsc(tenantId).forEach(a -> accountMap.put(a.getId(), a));
        return journalEntryRepository.findByTenantIdOrderByEntryDateDescCreatedAtDesc(tenantId).stream()
                .map(je -> toJournalEntryView(je, accountMap))
                .toList();
    }

    @Transactional
    public JournalEntryView createJournalEntry(CreateJournalEntryRequest req, UUID actorId) {
        UUID tenantId = TenantContext.currentOrDefault();
        ensureDefaultCoa(tenantId);
        if (req.lines() == null || req.lines().size() < 2) {
            throw new BusinessRuleException("Journal entry must have at least two lines");
        }
        BigDecimal totalDebit = BigDecimal.ZERO;
        BigDecimal totalCredit = BigDecimal.ZERO;
        for (JournalLineRequest line : req.lines()) {
            BigDecimal d = line.debit() != null ? line.debit().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
            BigDecimal c = line.credit() != null ? line.credit().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
            if (d.compareTo(BigDecimal.ZERO) < 0 || c.compareTo(BigDecimal.ZERO) < 0) {
                throw new BusinessRuleException("Debit and credit amounts must be non-negative");
            }
            totalDebit = totalDebit.add(d);
            totalCredit = totalCredit.add(c);
        }
        if (totalDebit.compareTo(totalCredit) != 0 || totalDebit.compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessRuleException(
                    "Journal entry must be balanced (total debits must equal total credits > 0)");
        }

        JournalEntryEntity je = new JournalEntryEntity();
        je.setTenantId(tenantId);
        je.setEntryNo("JE-" + Year.now().getValue() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        je.setEntryDate(req.entryDate() != null ? req.entryDate() : LocalDate.now());
        je.setReferenceType(req.referenceType() != null ? req.referenceType() : "MANUAL");
        je.setReferenceId(req.referenceId());
        je.setDescription(
                req.description() != null && !req.description().isBlank() ? req.description() : "Manual Journal Entry");
        je.setStatus("POSTED");
        je.setTotalDebit(totalDebit);
        je.setTotalCredit(totalCredit);
        je.setCreatedBy(actorId);
        JournalEntryEntity saved = journalEntryRepository.saveAndFlush(je);

        for (JournalLineRequest l : req.lines()) {
            JournalEntryLineEntity line = new JournalEntryLineEntity();
            line.setTenantId(tenantId);
            line.setJournalEntryId(saved.getId());
            line.setAccountId(l.accountId());
            line.setDescription(l.description());
            line.setDebit(l.debit() != null ? l.debit().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO);
            line.setCredit(l.credit() != null ? l.credit().setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO);
            journalEntryLineRepository.save(line);
        }
        journalEntryLineRepository.flush();

        Map<UUID, ChartOfAccountEntity> accountMap = new HashMap<>();
        coaRepository.findByTenantIdOrderByAccountCodeAsc(tenantId).forEach(a -> accountMap.put(a.getId(), a));
        return toJournalEntryView(saved, accountMap);
    }

    @Transactional
    public JournalEntryView reverseJournalEntry(UUID id, UUID actorId) {
        UUID tenantId = TenantContext.currentOrDefault();
        JournalEntryEntity orig = journalEntryRepository.findByIdAndTenantId(id, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Journal entry not found"));
        if ("REVERSED".equals(orig.getStatus())) {
            throw new BusinessRuleException("Journal entry is already reversed");
        }
        List<JournalEntryLineEntity> origLines = journalEntryLineRepository.findByJournalEntryId(orig.getId());
        List<JournalLineRequest> revLines = origLines.stream()
                .map(l -> new JournalLineRequest(l.getAccountId(),
                        "Reversal: " + (l.getDescription() != null ? l.getDescription() : ""), l.getCredit(),
                        l.getDebit()))
                .toList();
        orig.setStatus("REVERSED");
        journalEntryRepository.saveAndFlush(orig);
        return createJournalEntry(new CreateJournalEntryRequest(LocalDate.now(), "REVERSAL", orig.getId(),
                "Reversal of " + orig.getEntryNo(), revLines), actorId);
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getGeneralLedger(UUID accountId) {
        UUID tenantId = TenantContext.currentOrDefault();
        Map<UUID, ChartOfAccountEntity> accountMap = new HashMap<>();
        coaRepository.findByTenantIdOrderByAccountCodeAsc(tenantId).forEach(a -> accountMap.put(a.getId(), a));
        Map<UUID, JournalEntryEntity> entryMap = new HashMap<>();
        journalEntryRepository.findByTenantIdOrderByEntryDateDescCreatedAtDesc(tenantId)
                .forEach(e -> entryMap.put(e.getId(), e));

        List<JournalEntryLineEntity> lines = accountId != null
                ? journalEntryLineRepository.findByTenantIdAndAccountId(tenantId, accountId)
                : journalEntryLineRepository.findByTenantIdOrderByIdAsc(tenantId);

        List<Map<String, Object>> ledger = new ArrayList<>();
        for (JournalEntryLineEntity l : lines) {
            JournalEntryEntity je = entryMap.get(l.getJournalEntryId());
            if (je == null || "DRAFT".equals(je.getStatus()))
                continue;
            ChartOfAccountEntity acc = accountMap.get(l.getAccountId());
            ledger.add(Map.of(
                    "lineId", l.getId(),
                    "entryNo", je.getEntryNo(),
                    "entryDate", je.getEntryDate(),
                    "referenceType", je.getReferenceType() != null ? je.getReferenceType() : "",
                    "accountCode", acc != null ? acc.getAccountCode() : "",
                    "accountName", acc != null ? acc.getName() : "",
                    "description", l.getDescription() != null ? l.getDescription() : je.getDescription(),
                    "debit", l.getDebit(),
                    "credit", l.getCredit()));
        }
        return ledger;
    }

    // ============ FINANCIAL STATEMENTS ============

    @Transactional
    public Map<String, Object> getTrialBalance() {
        UUID tenantId = TenantContext.currentOrDefault();
        List<ChartOfAccountEntity> accounts = ensureDefaultCoa(tenantId);
        List<JournalEntryLineEntity> lines = journalEntryLineRepository.findByTenantIdOrderByIdAsc(tenantId);

        Map<UUID, BigDecimal> debitTotals = new HashMap<>();
        Map<UUID, BigDecimal> creditTotals = new HashMap<>();
        for (JournalEntryLineEntity l : lines) {
            debitTotals.merge(l.getAccountId(), l.getDebit(), BigDecimal::add);
            creditTotals.merge(l.getAccountId(), l.getCredit(), BigDecimal::add);
        }

        List<Map<String, Object>> rows = new ArrayList<>();
        BigDecimal grandDebit = BigDecimal.ZERO;
        BigDecimal grandCredit = BigDecimal.ZERO;
        for (ChartOfAccountEntity acc : accounts) {
            BigDecimal dr = debitTotals.getOrDefault(acc.getId(), BigDecimal.ZERO);
            BigDecimal cr = creditTotals.getOrDefault(acc.getId(), BigDecimal.ZERO);
            grandDebit = grandDebit.add(dr);
            grandCredit = grandCredit.add(cr);
            rows.add(Map.of(
                    "accountId", acc.getId(),
                    "accountCode", acc.getAccountCode(),
                    "accountName", acc.getName(),
                    "accountType", acc.getAccountType(),
                    "debit", dr,
                    "credit", cr,
                    "netBalance", dr.subtract(cr)));
        }
        return Map.of("rows", rows, "totalDebit", grandDebit, "totalCredit", grandCredit, "balanced",
                grandDebit.compareTo(grandCredit) == 0);
    }

    @Transactional
    public Map<String, Object> getProfitAndLoss() {
        Map<String, Object> tb = getTrialBalance();
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rows = (List<Map<String, Object>>) tb.get("rows");
        BigDecimal totalRevenue = BigDecimal.ZERO;
        BigDecimal totalExpense = BigDecimal.ZERO;
        List<Map<String, Object>> revenueRows = new ArrayList<>();
        List<Map<String, Object>> expenseRows = new ArrayList<>();

        for (Map<String, Object> r : rows) {
            String type = (String) r.get("accountType");
            BigDecimal dr = (BigDecimal) r.get("debit");
            BigDecimal cr = (BigDecimal) r.get("credit");
            if ("REVENUE".equals(type)) {
                BigDecimal amt = cr.subtract(dr);
                totalRevenue = totalRevenue.add(amt);
                revenueRows.add(Map.of("accountCode", r.get("accountCode"), "accountName", r.get("accountName"),
                        "amount", amt));
            } else if ("EXPENSE".equals(type)) {
                BigDecimal amt = dr.subtract(cr);
                totalExpense = totalExpense.add(amt);
                expenseRows.add(Map.of("accountCode", r.get("accountCode"), "accountName", r.get("accountName"),
                        "amount", amt));
            }
        }
        return Map.of(
                "revenues", revenueRows,
                "expenses", expenseRows,
                "totalRevenue", totalRevenue,
                "totalExpense", totalExpense,
                "netProfit", totalRevenue.subtract(totalExpense));
    }

    @Transactional
    public Map<String, Object> getBalanceSheet() {
        Map<String, Object> tb = getTrialBalance();
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> rows = (List<Map<String, Object>>) tb.get("rows");
        Map<String, Object> pnl = getProfitAndLoss();
        BigDecimal netProfit = (BigDecimal) pnl.get("netProfit");

        BigDecimal totalAssets = BigDecimal.ZERO;
        BigDecimal totalLiabilities = BigDecimal.ZERO;
        BigDecimal totalEquity = netProfit;
        List<Map<String, Object>> assets = new ArrayList<>();
        List<Map<String, Object>> liabilities = new ArrayList<>();
        List<Map<String, Object>> equity = new ArrayList<>();

        for (Map<String, Object> r : rows) {
            String type = (String) r.get("accountType");
            BigDecimal dr = (BigDecimal) r.get("debit");
            BigDecimal cr = (BigDecimal) r.get("credit");
            if ("ASSET".equals(type)) {
                BigDecimal amt = dr.subtract(cr);
                totalAssets = totalAssets.add(amt);
                assets.add(Map.of("accountCode", r.get("accountCode"), "accountName", r.get("accountName"), "amount",
                        amt));
            } else if ("LIABILITY".equals(type)) {
                BigDecimal amt = cr.subtract(dr);
                totalLiabilities = totalLiabilities.add(amt);
                liabilities.add(Map.of("accountCode", r.get("accountCode"), "accountName", r.get("accountName"),
                        "amount", amt));
            } else if ("EQUITY".equals(type)) {
                BigDecimal amt = cr.subtract(dr);
                totalEquity = totalEquity.add(amt);
                equity.add(Map.of("accountCode", r.get("accountCode"), "accountName", r.get("accountName"), "amount",
                        amt));
            }
        }
        equity.add(
                Map.of("accountCode", "NET", "accountName", "Current Period Net Profit/(Loss)", "amount", netProfit));

        return Map.of(
                "assets", assets,
                "liabilities", liabilities,
                "equity", equity,
                "totalAssets", totalAssets,
                "totalLiabilities", totalLiabilities,
                "totalEquity", totalEquity,
                "balanced", totalAssets.compareTo(totalLiabilities.add(totalEquity)) == 0);
    }

    /**
     * Reconciles Trial Balance, Balance Sheet, and AR Invoice-to-Payment subledger totals.
     */
    @Transactional
    public Map<String, Object> reconcileFinancials() {
        UUID tenantId = TenantContext.currentOrDefault();
        Map<String, Object> trialBalance = getTrialBalance();
        Map<String, Object> balanceSheet = getBalanceSheet();

        boolean tbBalanced = Boolean.TRUE.equals(trialBalance.get("balanced"));
        boolean bsBalanced = Boolean.TRUE.equals(balanceSheet.get("balanced"));

        List<InvoiceEntity> invoices = invoiceRepository.findByTenantIdOrderByIssueDateDescCreatedAtDesc(tenantId);
        int mismatchedInvoices = 0;
        BigDecimal totalInvoiced = BigDecimal.ZERO;
        BigDecimal totalPaidOnInvoices = BigDecimal.ZERO;
        for (InvoiceEntity inv : invoices) {
            BigDecimal invTotal = inv.getTotalAmount() != null ? inv.getTotalAmount() : BigDecimal.ZERO;
            BigDecimal invPaid = inv.getPaidAmount() != null ? inv.getPaidAmount() : BigDecimal.ZERO;
            totalInvoiced = totalInvoiced.add(invTotal);
            totalPaidOnInvoices = totalPaidOnInvoices.add(invPaid);
            List<PaymentEntity> payments = paymentRepository.findByTenantIdAndInvoiceIdOrderByPaymentDateDesc(tenantId, inv.getId());
            BigDecimal sumPayments = payments.stream()
                    .map(p -> p.getAmount() != null ? p.getAmount() : BigDecimal.ZERO)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            if (invPaid.compareTo(sumPayments) != 0) {
                mismatchedInvoices++;
            }
        }

        boolean subledgerReconciled = mismatchedInvoices == 0;
        return Map.of(
                "trialBalanceBalanced", tbBalanced,
                "balanceSheetBalanced", bsBalanced,
                "arSubledgerReconciled", subledgerReconciled,
                "mismatchedInvoices", mismatchedInvoices,
                "totalInvoiced", totalInvoiced,
                "totalPaid", totalPaidOnInvoices,
                "fullyReconciled", tbBalanced && bsBalanced && subledgerReconciled
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getCashFlow() {
        UUID tenantId = TenantContext.currentOrDefault();
        BigDecimal cashInflows = paymentRepository.findByTenantIdOrderByPaymentDateDesc(tenantId).stream()
                .map(PaymentEntity::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal apOutflows = apPaymentRepository.findByTenantIdOrderByPaymentDateDescCreatedAtDesc(tenantId).stream()
                .map(ApPaymentEntity::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal expenseOutflows = expenseRepository.findByTenantIdOrderByExpenseDateDescCreatedAtDesc(tenantId)
                .stream()
                .filter(e -> !"CANCELLED".equals(e.getStatus()))
                .map(ExpenseEntity::getTotalAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalOutflows = apOutflows.add(expenseOutflows);
        return Map.of(
                "operatingInflows", cashInflows,
                "operatingOutflows", totalOutflows,
                "apOutflows", apOutflows,
                "expenseOutflows", expenseOutflows,
                "netOperatingCashFlow", cashInflows.subtract(totalOutflows));
    }

    // ============ BANK ACCOUNTS & RECONCILIATION ============

    @Transactional(readOnly = true)
    public List<BankAccountEntity> listBankAccounts() {
        return bankAccountRepository.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault());
    }

    @Transactional
    public BankAccountEntity createBankAccount(CreateBankAccountRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        BankAccountEntity ba = new BankAccountEntity();
        ba.setTenantId(tenantId);
        ba.setAccountName(req.accountName());
        ba.setBankName(req.bankName());
        ba.setAccountNumber(req.accountNumber());
        ba.setCurrency(
                req.currency() != null ? req.currency().toUpperCase() : getOrCreateSettings().getDefaultCurrency());
        ba.setGlAccountId(req.glAccountId());
        ba.setCurrentBalance(req.openingBalance() != null ? req.openingBalance() : BigDecimal.ZERO);
        return bankAccountRepository.saveAndFlush(ba);
    }

    @Transactional(readOnly = true)
    public List<BankStatementLineEntity> listBankStatements(UUID bankAccountId) {
        return bankStatementLineRepository.findByTenantIdAndBankAccountIdOrderByStatementDateDesc(
                TenantContext.currentOrDefault(), bankAccountId);
    }

    @Transactional
    public BankStatementLineEntity addBankStatementLine(UUID bankAccountId, AddBankStatementLineRequest req) {
        UUID tenantId = TenantContext.currentOrDefault();
        bankAccountRepository.findByIdAndTenantId(bankAccountId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Bank account not found"));
        BankStatementLineEntity line = new BankStatementLineEntity();
        line.setTenantId(tenantId);
        line.setBankAccountId(bankAccountId);
        line.setStatementDate(req.statementDate() != null ? req.statementDate() : LocalDate.now());
        line.setDescription(req.description());
        line.setReferenceNo(req.referenceNo());
        line.setAmount(req.amount().setScale(2, RoundingMode.HALF_UP));
        line.setLineType(req.lineType() != null ? req.lineType().toUpperCase() : "CREDIT");
        return bankStatementLineRepository.saveAndFlush(line);
    }

    @Transactional
    public BankStatementLineEntity reconcileBankStatementLine(UUID lineId, UUID journalLineId) {
        UUID tenantId = TenantContext.currentOrDefault();
        BankStatementLineEntity line = bankStatementLineRepository.findByIdAndTenantId(lineId, tenantId)
                .orElseThrow(() -> new ResourceNotFoundException("Bank statement line not found"));
        line.setReconciled(true);
        line.setMatchedJournalLineId(journalLineId);
        line.setReconciledAt(Instant.now());
        return bankStatementLineRepository.saveAndFlush(line);
    }

    // ============ CREDIT & DEBIT NOTES ============

    @Transactional(readOnly = true)
    public List<CreditDebitNoteEntity> listCreditDebitNotes() {
        return creditDebitNoteRepository
                .findByTenantIdOrderByIssueDateDescCreatedAtDesc(TenantContext.currentOrDefault());
    }

    @Transactional
    public CreditDebitNoteEntity createCreditDebitNote(CreateCreditDebitNoteRequest req, UUID actorId) {
        UUID tenantId = TenantContext.currentOrDefault();
        FinanceSettingsEntity settings = getOrCreateSettings();
        String noteType = req.noteType() != null ? req.noteType().trim().toUpperCase() : "CREDIT_NOTE";
        String partyType = req.partyType() != null ? req.partyType().trim().toUpperCase()
                : ("CREDIT_NOTE".equals(noteType) ? "CUSTOMER" : "SUPPLIER");
        String taxCode = req.taxCode() != null && !req.taxCode().isBlank() ? req.taxCode().trim().toUpperCase()
                : settings.getTaxCode();
        BigDecimal taxRate = resolveTaxRate(tenantId, settings, taxCode, "STANDARD");
        BigDecimal subtotal = req.subtotal() != null ? req.subtotal().setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        BigDecimal taxAmt = subtotal.multiply(taxRate).divide(HUNDRED, 2, RoundingMode.HALF_UP);

        CreditDebitNoteEntity note = new CreditDebitNoteEntity();
        note.setTenantId(tenantId);
        note.setNoteNo(("CREDIT_NOTE".equals(noteType) ? "CN-" : "DN-") + Year.now().getValue() + "-"
                + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        note.setNoteType(noteType);
        note.setPartyType(partyType);
        note.setPartyId(req.partyId());
        note.setPartyName(req.partyName());
        note.setInvoiceId(req.invoiceId());
        note.setIssueDate(req.issueDate() != null ? req.issueDate() : LocalDate.now());
        note.setCurrency(req.currency() != null ? req.currency().toUpperCase() : settings.getDefaultCurrency());
        note.setTaxCode(taxCode);
        note.setTaxRate(taxRate);
        note.setSubtotal(subtotal);
        note.setTaxAmount(taxAmt);
        note.setTotalAmount(subtotal.add(taxAmt));
        note.setReason(req.reason());
        note.setStatus("ISSUED");
        note.setCreatedBy(actorId);
        CreditDebitNoteEntity saved = creditDebitNoteRepository.saveAndFlush(note);

        postCreditDebitNoteJournal(tenantId, saved, actorId);
        return saved;
    }

    // ============ ACCOUNTS PAYABLE ============

    @Transactional(readOnly = true)
    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> listApInvoices() {
        UUID tenantId = TenantContext.currentOrDefault();
        List<Object[]> rows = entityManager.createNativeQuery(
                "SELECT si.id, si.invoice_number, si.supplier_id, s.name, si.invoice_date, si.due_date, si.currency_code, "
                        +
                        "si.total_amount, si.tax_amount, COALESCE(si.paid_amount, 0), si.status, si.match_status " +
                        "FROM supplier_invoices si LEFT JOIN suppliers s ON s.id = si.supplier_id " +
                        "WHERE si.tenant_id = :tid ORDER BY si.invoice_date DESC")
                .setParameter("tid", tenantId).getResultList();

        List<Map<String, Object>> result = new ArrayList<>();
        for (Object[] r : rows) {
            BigDecimal total = r[7] instanceof Number n ? BigDecimal.valueOf(n.doubleValue()) : BigDecimal.ZERO;
            BigDecimal paid = r[9] instanceof Number n ? BigDecimal.valueOf(n.doubleValue()) : BigDecimal.ZERO;
            result.add(Map.ofEntries(
                    Map.entry("id", r[0]),
                    Map.entry("invoiceNumber", r[1]),
                    Map.entry("supplierId", r[2]),
                    Map.entry("supplierName", r[3] != null ? r[3] : ""),
                    Map.entry("invoiceDate", r[4]),
                    Map.entry("dueDate", r[5] != null ? r[5] : r[4]),
                    Map.entry("currency", r[6]),
                    Map.entry("totalAmount", total),
                    Map.entry("taxAmount",
                            r[8] instanceof Number n ? BigDecimal.valueOf(n.doubleValue()) : BigDecimal.ZERO),
                    Map.entry("paidAmount", paid),
                    Map.entry("balanceDue", total.subtract(paid).max(BigDecimal.ZERO)),
                    Map.entry("status", r[10]),
                    Map.entry("matchStatus", r[11])));
        }
        return result;
    }

    @Transactional
    @SuppressWarnings("unchecked")
    public ApPaymentEntity recordApPayment(UUID supplierInvoiceId, RecordPaymentRequest req, UUID actorId) {
        UUID tenantId = TenantContext.currentOrDefault();
        List<Object[]> rows = entityManager.createNativeQuery(
                "SELECT id, invoice_number, total_amount, COALESCE(paid_amount, 0) FROM supplier_invoices WHERE id = :id AND tenant_id = :tid")
                .setParameter("id", supplierInvoiceId).setParameter("tid", tenantId).getResultList();
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Supplier invoice not found");
        }
        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new BusinessRuleException("Payment amount must be positive");
        }
        Object[] row = rows.get(0);
        String invNo = (String) row[1];
        BigDecimal total = row[2] instanceof Number n ? BigDecimal.valueOf(n.doubleValue()) : BigDecimal.ZERO;
        BigDecimal paid = row[3] instanceof Number n ? BigDecimal.valueOf(n.doubleValue()) : BigDecimal.ZERO;
        BigDecimal amt = req.amount().setScale(2, RoundingMode.HALF_UP);

        ApPaymentEntity p = new ApPaymentEntity();
        p.setTenantId(tenantId);
        p.setPaymentNo(
                "AP-PAY-" + Year.now().getValue() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase());
        p.setSupplierInvoiceId(supplierInvoiceId);
        p.setAmount(amt);
        p.setPaymentDate(req.paymentDate() != null ? req.paymentDate() : LocalDate.now());
        p.setPaymentMethod(req.paymentMethod() != null ? req.paymentMethod().toUpperCase() : "BANK_TRANSFER");
        p.setReferenceNo(req.referenceNo());
        p.setNotes(req.notes());
        p.setRecordedBy(actorId);
        ApPaymentEntity saved = apPaymentRepository.saveAndFlush(p);

        BigDecimal newPaid = paid.add(amt);
        String newStatus = newPaid.compareTo(total) >= 0 ? "PAID" : "APPROVED";
        entityManager.createNativeQuery(
                "UPDATE supplier_invoices SET paid_amount = :paid, status = :status, updated_at = now() WHERE id = :id AND tenant_id = :tid")
                .setParameter("paid", newPaid).setParameter("status", newStatus).setParameter("id", supplierInvoiceId)
                .setParameter("tid", tenantId).executeUpdate();

        // Auto-post GL: DR Accounts Payable, CR Cash & Bank
        ensureDefaultCoa(tenantId);
        UUID apAcc = findAccountBySubType(tenantId, "ACCOUNTS_PAYABLE");
        UUID cashAcc = findAccountBySubType(tenantId, "CASH_BANK");
        if (apAcc != null && cashAcc != null) {
            createJournalEntry(new CreateJournalEntryRequest(
                    saved.getPaymentDate(), "AP_PAYMENT", saved.getId(),
                    "AP Payment " + saved.getPaymentNo() + " for Supplier Invoice " + invNo,
                    List.of(
                            new JournalLineRequest(apAcc, "Settle AP " + invNo, amt, BigDecimal.ZERO),
                            new JournalLineRequest(cashAcc, "Bank Outflow " + saved.getPaymentNo(), BigDecimal.ZERO,
                                    amt))),
                    actorId);
        }
        return saved;
    }

    // ============ GL AUTO-POSTING HELPERS ============

    private UUID findAccountBySubType(UUID tenantId, String subType) {
        return coaRepository.findFirstByTenantIdAndSubTypeAndActiveTrue(tenantId, subType)
                .map(ChartOfAccountEntity::getId)
                .orElse(null);
    }

    private void postInvoiceJournal(UUID tenantId, InvoiceEntity inv, UUID actorId) {
        ensureDefaultCoa(tenantId);
        UUID arAcc = findAccountBySubType(tenantId, "ACCOUNTS_RECEIVABLE");
        UUID salesAcc = findAccountBySubType(tenantId, "SALES_REVENUE");
        UUID vatAcc = findAccountBySubType(tenantId, "OUTPUT_VAT");
        if (arAcc == null || salesAcc == null || inv.getTotalAmount().compareTo(BigDecimal.ZERO) <= 0)
            return;

        List<JournalLineRequest> lines = new ArrayList<>();
        lines.add(new JournalLineRequest(arAcc, "AR " + inv.getInvoiceNo(), inv.getTotalAmount(), BigDecimal.ZERO));
        if (inv.getSubtotal().compareTo(BigDecimal.ZERO) > 0) {
            lines.add(new JournalLineRequest(salesAcc, "Sales " + inv.getInvoiceNo(), BigDecimal.ZERO,
                    inv.getSubtotal()));
        }
        if (vatAcc != null && inv.getVatAmount().compareTo(BigDecimal.ZERO) > 0) {
            lines.add(new JournalLineRequest(vatAcc, "Output VAT " + inv.getInvoiceNo(), BigDecimal.ZERO,
                    inv.getVatAmount()));
        }
        createJournalEntry(new CreateJournalEntryRequest(inv.getIssueDate(), "CUSTOMER_INVOICE", inv.getId(),
                "Tax Invoice " + inv.getInvoiceNo(), lines), actorId);
    }

    private void postPaymentJournal(UUID tenantId, InvoiceEntity inv, PaymentEntity pay, UUID actorId) {
        ensureDefaultCoa(tenantId);
        UUID cashAcc = findAccountBySubType(tenantId, "CASH_BANK");
        UUID arAcc = findAccountBySubType(tenantId, "ACCOUNTS_RECEIVABLE");
        if (cashAcc == null || arAcc == null)
            return;
        createJournalEntry(new CreateJournalEntryRequest(
                pay.getPaymentDate(), "CUSTOMER_PAYMENT", pay.getId(),
                "Receipt " + pay.getPaymentNo() + " for " + inv.getInvoiceNo(),
                List.of(
                        new JournalLineRequest(cashAcc, "Receipt " + pay.getPaymentNo(), pay.getAmount(),
                                BigDecimal.ZERO),
                        new JournalLineRequest(arAcc, "AR Settlement " + inv.getInvoiceNo(), BigDecimal.ZERO,
                                pay.getAmount()))),
                actorId);
    }

    private void postExpenseJournal(UUID tenantId, ExpenseEntity exp, UUID actorId) {
        ensureDefaultCoa(tenantId);
        UUID expAcc = findAccountBySubType(tenantId, "OPERATING_EXPENSE");
        UUID inputVatAcc = findAccountBySubType(tenantId, "INPUT_VAT");
        UUID apAcc = findAccountBySubType(tenantId, "ACCOUNTS_PAYABLE");
        if (expAcc == null || apAcc == null || exp.getTotalAmount().compareTo(BigDecimal.ZERO) <= 0)
            return;

        List<JournalLineRequest> lines = new ArrayList<>();
        if (exp.getAmountExclVat().compareTo(BigDecimal.ZERO) > 0) {
            lines.add(new JournalLineRequest(expAcc, "Expense " + exp.getExpenseNo(), exp.getAmountExclVat(),
                    BigDecimal.ZERO));
        }
        if (inputVatAcc != null && exp.getVatAmount().compareTo(BigDecimal.ZERO) > 0) {
            lines.add(new JournalLineRequest(inputVatAcc, "Input VAT " + exp.getExpenseNo(), exp.getVatAmount(),
                    BigDecimal.ZERO));
        }
        lines.add(new JournalLineRequest(apAcc, "AP " + exp.getVendorName(), BigDecimal.ZERO, exp.getTotalAmount()));
        createJournalEntry(new CreateJournalEntryRequest(exp.getExpenseDate(), "EXPENSE", exp.getId(),
                "Expense " + exp.getExpenseNo(), lines), actorId);
    }

    private void postCreditDebitNoteJournal(UUID tenantId, CreditDebitNoteEntity note, UUID actorId) {
        ensureDefaultCoa(tenantId);
        if (note.getTotalAmount().compareTo(BigDecimal.ZERO) <= 0)
            return;
        if ("CREDIT_NOTE".equals(note.getNoteType())) {
            UUID arAcc = findAccountBySubType(tenantId, "ACCOUNTS_RECEIVABLE");
            UUID salesAcc = findAccountBySubType(tenantId, "SALES_REVENUE");
            UUID vatAcc = findAccountBySubType(tenantId, "OUTPUT_VAT");
            if (arAcc == null || salesAcc == null)
                return;
            List<JournalLineRequest> lines = new ArrayList<>();
            lines.add(new JournalLineRequest(salesAcc, "Credit Note " + note.getNoteNo(), note.getSubtotal(),
                    BigDecimal.ZERO));
            if (vatAcc != null && note.getTaxAmount().compareTo(BigDecimal.ZERO) > 0) {
                lines.add(new JournalLineRequest(vatAcc, "VAT Adj " + note.getNoteNo(), note.getTaxAmount(),
                        BigDecimal.ZERO));
            }
            lines.add(new JournalLineRequest(arAcc, "AR Credit " + note.getNoteNo(), BigDecimal.ZERO,
                    note.getTotalAmount()));
            createJournalEntry(new CreateJournalEntryRequest(note.getIssueDate(), "CREDIT_NOTE", note.getId(),
                    "Credit Note " + note.getNoteNo(), lines), actorId);
        } else {
            UUID apAcc = findAccountBySubType(tenantId, "ACCOUNTS_PAYABLE");
            UUID invAcc = findAccountBySubType(tenantId, "INVENTORY");
            UUID inputVatAcc = findAccountBySubType(tenantId, "INPUT_VAT");
            if (apAcc == null || invAcc == null)
                return;
            List<JournalLineRequest> lines = new ArrayList<>();
            lines.add(new JournalLineRequest(apAcc, "Debit Note " + note.getNoteNo(), note.getTotalAmount(),
                    BigDecimal.ZERO));
            lines.add(new JournalLineRequest(invAcc, "Purchase Return " + note.getNoteNo(), BigDecimal.ZERO,
                    note.getSubtotal()));
            if (inputVatAcc != null && note.getTaxAmount().compareTo(BigDecimal.ZERO) > 0) {
                lines.add(new JournalLineRequest(inputVatAcc, "Input VAT Adj " + note.getNoteNo(), BigDecimal.ZERO,
                        note.getTaxAmount()));
            }
            createJournalEntry(new CreateJournalEntryRequest(note.getIssueDate(), "DEBIT_NOTE", note.getId(),
                    "Debit Note " + note.getNoteNo(), lines), actorId);
        }
    }

    private JournalEntryView toJournalEntryView(JournalEntryEntity je, Map<UUID, ChartOfAccountEntity> accountMap) {
        List<JournalLineView> lines = journalEntryLineRepository.findByJournalEntryId(je.getId()).stream()
                .map(l -> {
                    ChartOfAccountEntity acc = accountMap.get(l.getAccountId());
                    return new JournalLineView(
                            l.getId(), l.getAccountId(),
                            acc != null ? acc.getAccountCode() : "",
                            acc != null ? acc.getName() : "",
                            l.getDescription(), l.getDebit(), l.getCredit());
                }).toList();
        return new JournalEntryView(
                je.getId(), je.getEntryNo(), je.getEntryDate(), je.getReferenceType(), je.getReferenceId(),
                je.getDescription(), je.getStatus(), je.getTotalDebit(), je.getTotalCredit(), je.getCreatedAt(), lines);
    }

    private InvoiceView toInvoiceView(InvoiceEntity e) {
        List<InvoiceItemView> items = invoiceItemRepository.findByInvoiceId(e.getId()).stream()
                .map(i -> new InvoiceItemView(
                        i.getId(), i.getDescription(), i.getQuantity(), i.getUnitPrice(),
                        i.getVatRate(), i.getVatAmount(), i.getLineTotal()))
                .toList();
        return new InvoiceView(
                e.getId(), e.getInvoiceNo(), e.getCustomerId(), e.getCustomerName(), e.getCustomerTrn(),
                e.getProjectId(), e.getSalesOrderId(), e.getIssueDate(), e.getDueDate(),
                e.getCurrency(), e.getTaxTreatment(), e.getCountryCode(), e.getTaxCode(),
                e.getVatRate(), e.getSubtotal(), e.getVatAmount(), e.getTotalAmount(),
                e.getPaidAmount(), e.getTotalAmount().subtract(e.getPaidAmount()).max(BigDecimal.ZERO),
                e.getStatus(), e.getNotes(), e.getCreatedAt(), items);
    }
}
