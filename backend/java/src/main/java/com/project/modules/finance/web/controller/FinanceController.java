package com.project.modules.finance.web.controller;

import com.project.modules.finance.application.service.FinanceService;
import com.project.modules.finance.application.service.FinanceService.*;
import com.project.modules.finance.domain.model.*;
import com.project.modules.security.api.UserPrincipal;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/finance")
public class FinanceController {

    private final FinanceService financeService;

    public FinanceController(FinanceService financeService) {
        this.financeService = financeService;
    }

    @GetMapping("/summary")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public Map<String, Object> summary() {
        return financeService.getFinanceSummary();
    }

    @GetMapping("/settings")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public FinanceSettingsEntity getSettings() {
        return financeService.getOrCreateSettings();
    }

    @PutMapping("/settings")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public FinanceSettingsEntity updateSettings(@RequestBody UpdateSettingsRequest request) {
        return financeService.updateSettings(request);
    }

    // ============ INVOICES & AR ============

    @GetMapping("/invoices")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<InvoiceView> listInvoices(@RequestParam(required = false) String status) {
        return financeService.listInvoices(status);
    }

    @GetMapping("/invoices/{id}")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public InvoiceView getInvoice(@PathVariable UUID id) {
        return financeService.getInvoice(id);
    }

    @PostMapping("/invoices")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public InvoiceView createInvoice(
            @RequestBody CreateInvoiceRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return financeService.createInvoice(request, user != null ? user.getId() : null);
    }

    @PostMapping("/invoices/from-sales-order/{salesOrderId}")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public InvoiceView createInvoiceFromSalesOrder(
            @PathVariable UUID salesOrderId,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return financeService.createInvoiceFromSalesOrder(salesOrderId, user != null ? user.getId() : null);
    }

    @PatchMapping("/invoices/{id}/status")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public InvoiceView updateInvoiceStatus(
            @PathVariable UUID id,
            @RequestBody Map<String, String> body
    ) {
        return financeService.updateInvoiceStatus(id, body.getOrDefault("status", "ISSUED"));
    }

    @GetMapping("/payments")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<PaymentEntity> listPayments(@RequestParam(required = false) UUID invoiceId) {
        return financeService.listPayments(invoiceId);
    }

    @PostMapping("/invoices/{invoiceId}/payments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public PaymentEntity recordPayment(
            @PathVariable UUID invoiceId,
            @RequestBody RecordPaymentRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return financeService.recordPayment(invoiceId, request, user != null ? user.getId() : null);
    }

    @GetMapping("/ar/aging")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<Map<String, Object>> getArAging() {
        return financeService.getArAging();
    }

    // ============ ACCOUNTS PAYABLE ============

    @GetMapping("/ap/invoices")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<Map<String, Object>> listApInvoices() {
        return financeService.listApInvoices();
    }

    @PostMapping("/ap/invoices/{supplierInvoiceId}/payments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public ApPaymentEntity recordApPayment(
            @PathVariable UUID supplierInvoiceId,
            @RequestBody RecordPaymentRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return financeService.recordApPayment(supplierInvoiceId, request, user != null ? user.getId() : null);
    }

    // ============ EXPENSES ============

    @GetMapping("/expenses")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<ExpenseEntity> listExpenses() {
        return financeService.listExpenses();
    }

    @PostMapping("/expenses")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public ExpenseEntity createExpense(
            @RequestBody CreateExpenseRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return financeService.createExpense(request, user != null ? user.getId() : null);
    }

    // ============ VAT RETURNS ============

    @GetMapping("/vat-return")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public VatReturnSummary getVatReturn(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        return financeService.getVatReturnSummary(from, to);
    }

    @GetMapping("/vat-returns")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<VatReturnEntity> listVatReturns() {
        return financeService.listVatReturns();
    }

    @PostMapping("/vat-returns/file")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public VatReturnEntity fileVatReturn(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return financeService.fileVatReturn(from, to, user != null ? user.getId() : null);
    }

    // ============ CHART OF ACCOUNTS & GENERAL LEDGER ============

    @GetMapping("/coa")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<ChartOfAccountEntity> listAccounts() {
        return financeService.listAccounts();
    }

    @PostMapping("/coa")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public ChartOfAccountEntity createAccount(@RequestBody CreateAccountRequest request) {
        return financeService.createAccount(request);
    }

    @GetMapping("/journal-entries")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<JournalEntryView> listJournalEntries() {
        return financeService.listJournalEntries();
    }

    @PostMapping("/journal-entries")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public JournalEntryView createJournalEntry(
            @RequestBody CreateJournalEntryRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return financeService.createJournalEntry(request, user != null ? user.getId() : null);
    }

    @PostMapping("/journal-entries/{id}/reverse")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public JournalEntryView reverseJournalEntry(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return financeService.reverseJournalEntry(id, user != null ? user.getId() : null);
    }

    @GetMapping("/general-ledger")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<Map<String, Object>> getGeneralLedger(@RequestParam(required = false) UUID accountId) {
        return financeService.getGeneralLedger(accountId);
    }

    // ============ FINANCIAL STATEMENTS ============

    @GetMapping("/reports/trial-balance")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public Map<String, Object> trialBalance() {
        return financeService.getTrialBalance();
    }

    @GetMapping("/reports/profit-and-loss")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public Map<String, Object> profitAndLoss() {
        return financeService.getProfitAndLoss();
    }

    @GetMapping("/reports/balance-sheet")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public Map<String, Object> balanceSheet() {
        return financeService.getBalanceSheet();
    }

    @GetMapping("/reports/cash-flow")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public Map<String, Object> cashFlow() {
        return financeService.getCashFlow();
    }

    @GetMapping("/reconciliation")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public Map<String, Object> reconciliation() {
        return financeService.reconcileFinancials();
    }

    // ============ BANK ACCOUNTS & RECONCILIATION ============

    @GetMapping("/bank-accounts")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<BankAccountEntity> listBankAccounts() {
        return financeService.listBankAccounts();
    }

    @PostMapping("/bank-accounts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public BankAccountEntity createBankAccount(@RequestBody CreateBankAccountRequest request) {
        return financeService.createBankAccount(request);
    }

    @GetMapping("/bank-accounts/{bankAccountId}/statements")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<BankStatementLineEntity> listBankStatements(@PathVariable UUID bankAccountId) {
        return financeService.listBankStatements(bankAccountId);
    }

    @PostMapping("/bank-accounts/{bankAccountId}/statements")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public BankStatementLineEntity addBankStatementLine(
            @PathVariable UUID bankAccountId,
            @RequestBody AddBankStatementLineRequest request
    ) {
        return financeService.addBankStatementLine(bankAccountId, request);
    }

    @PostMapping("/bank-statements/{lineId}/reconcile")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public BankStatementLineEntity reconcileBankStatementLine(
            @PathVariable UUID lineId,
            @RequestBody(required = false) Map<String, UUID> body
    ) {
        UUID journalLineId = body != null ? body.get("journalLineId") : null;
        return financeService.reconcileBankStatementLine(lineId, journalLineId);
    }

    // ============ CREDIT & DEBIT NOTES ============

    @GetMapping("/credit-debit-notes")
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.READ')")
    public List<CreditDebitNoteEntity> listCreditDebitNotes() {
        return financeService.listCreditDebitNotes();
    }

    @PostMapping("/credit-debit-notes")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("@authz.hasPermission(authentication, 'FINANCE.WRITE')")
    public CreditDebitNoteEntity createCreditDebitNote(
            @RequestBody CreateCreditDebitNoteRequest request,
            @AuthenticationPrincipal UserPrincipal user
    ) {
        return financeService.createCreditDebitNote(request, user != null ? user.getId() : null);
    }
}
