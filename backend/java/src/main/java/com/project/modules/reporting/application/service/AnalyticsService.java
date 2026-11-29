package com.project.modules.reporting.application.service;

import com.project.modules.tenancy.api.TenantContext;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AnalyticsService {

    private final JdbcTemplate jdbcTemplate;

    public AnalyticsService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getExecutiveAnalytics() {
        UUID tenantId = TenantContext.currentOrDefault();

        Map<String, Object> finance = querySingleRow(
                """
                SELECT
                    COALESCE(SUM(CASE WHEN status <> 'CANCELLED' THEN total_amount ELSE 0 END), 0) AS total_invoiced,
                    COALESCE(SUM(CASE WHEN status <> 'CANCELLED' THEN paid_amount ELSE 0 END), 0) AS total_collected,
                    COALESCE(SUM(CASE WHEN status NOT IN ('CANCELLED', 'DRAFT') THEN vat_amount ELSE 0 END), 0) AS output_vat,
                    COUNT(*) AS invoice_count
                FROM invoices WHERE tenant_id = ?
                """,
                tenantId
        );

        Map<String, Object> expenses = querySingleRow(
                """
                SELECT
                    COALESCE(SUM(CASE WHEN status <> 'CANCELLED' THEN total_amount ELSE 0 END), 0) AS total_expenses,
                    COALESCE(SUM(CASE WHEN status <> 'CANCELLED' THEN vat_amount ELSE 0 END), 0) AS input_vat
                FROM expenses WHERE tenant_id = ?
                """,
                tenantId
        );

        Map<String, Object> projects = querySingleRow(
                """
                SELECT
                    COUNT(*) AS total_projects,
                    COALESCE(SUM(CASE WHEN status IN ('PLANNING','IN_PROGRESS') THEN 1 ELSE 0 END), 0) AS active_projects
                FROM projects WHERE tenant_id = ? AND deleted_at IS NULL
                """,
                tenantId
        );

        Map<String, Object> tasksAndSnags = querySingleRow(
                """
                SELECT
                    (SELECT COUNT(*) FROM installation_tasks WHERE tenant_id = ?) AS total_tasks,
                    (SELECT COUNT(*) FROM installation_tasks WHERE tenant_id = ? AND status = 'COMPLETED') AS completed_tasks,
                    (SELECT COUNT(*) FROM project_snags WHERE tenant_id = ? AND status IN ('OPEN','IN_PROGRESS')) AS open_snags
                """,
                tenantId, tenantId, tenantId
        );

        Map<String, Object> dispatch = querySingleRow(
                """
                SELECT
                    COUNT(*) AS total_dispatches,
                    COALESCE(SUM(CASE WHEN status = 'DISPATCHED' THEN 1 ELSE 0 END), 0) AS in_transit,
                    COALESCE(SUM(CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END), 0) AS delivered,
                    COALESCE(SUM(total_qty), 0) AS total_dispatched_qty
                FROM dispatch_notes WHERE tenant_id = ?
                """,
                tenantId
        );

        Map<String, Object> sales = querySingleRow(
                """
                SELECT
                    (SELECT COUNT(*) FROM quotations WHERE tenant_id = ?) AS quotation_count,
                    (SELECT COUNT(*) FROM sales_orders WHERE tenant_id = ?) AS sales_order_count,
                    (SELECT COALESCE(SUM(total_amount), 0) FROM sales_orders WHERE tenant_id = ?) AS sales_order_value
                """,
                tenantId, tenantId, tenantId
        );

        Map<String, Object> inventory = querySingleRow(
                """
                SELECT
                    COUNT(*) AS material_count,
                    COALESCE(SUM(CASE WHEN current_stock <= reorder_level THEN 1 ELSE 0 END), 0) AS low_stock_count
                FROM raw_materials WHERE tenant_id = ?
                """,
                tenantId
        );

        BigDecimal outputVat = toBigDecimal(finance.get("output_vat"));
        BigDecimal inputVat = toBigDecimal(expenses.get("input_vat"));
        BigDecimal totalInvoiced = toBigDecimal(finance.get("total_invoiced"));
        BigDecimal totalCollected = toBigDecimal(finance.get("total_collected"));

        Map<String, Object> financeBlock = new LinkedHashMap<>(finance);
        financeBlock.putAll(expenses);
        financeBlock.put("total_outstanding", totalInvoiced.subtract(totalCollected).max(BigDecimal.ZERO));
        financeBlock.put("net_vat_payable", outputVat.subtract(inputVat));

        Map<String, Object> projectBlock = new LinkedHashMap<>(projects);
        projectBlock.putAll(tasksAndSnags);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("tenant_id", tenantId);
        result.put("finance", financeBlock);
        result.put("projects", projectBlock);
        result.put("dispatch", dispatch);
        result.put("sales", sales);
        result.put("inventory", inventory);
        return result;
    }

    @Transactional(readOnly = true)
    public String exportInvoicesCsv() {
        UUID tenantId = TenantContext.currentOrDefault();
        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                """
                SELECT invoice_no, customer_name, customer_trn, issue_date, due_date, currency,
                       tax_treatment, vat_rate, subtotal, vat_amount, total_amount, paid_amount, status
                FROM invoices
                WHERE tenant_id = ?
                ORDER BY issue_date DESC, created_at DESC
                """,
                tenantId
        );

        StringBuilder sb = new StringBuilder();
        sb.append("InvoiceNo,CustomerName,CustomerTRN,IssueDate,DueDate,Currency,TaxTreatment,VatRate,Subtotal,VatAmount,TotalAmount,PaidAmount,Status\n");
        for (Map<String, Object> r : rows) {
            sb.append(csv(r.get("invoice_no"))).append(',')
              .append(csv(r.get("customer_name"))).append(',')
              .append(csv(r.get("customer_trn"))).append(',')
              .append(csv(r.get("issue_date"))).append(',')
              .append(csv(r.get("due_date"))).append(',')
              .append(csv(r.get("currency"))).append(',')
              .append(csv(r.get("tax_treatment"))).append(',')
              .append(csv(r.get("vat_rate"))).append(',')
              .append(csv(r.get("subtotal"))).append(',')
              .append(csv(r.get("vat_amount"))).append(',')
              .append(csv(r.get("total_amount"))).append(',')
              .append(csv(r.get("paid_amount"))).append(',')
              .append(csv(r.get("status"))).append('\n');
        }
        return sb.toString();
    }

    private Map<String, Object> querySingleRow(String sql, Object... args) {
        try {
            return jdbcTemplate.queryForMap(sql, args);
        } catch (Exception ex) {
            return Map.of();
        }
    }

    private BigDecimal toBigDecimal(Object val) {
        if (val instanceof BigDecimal bd) return bd;
        if (val instanceof Number n) return BigDecimal.valueOf(n.doubleValue());
        return BigDecimal.ZERO;
    }

    private String csv(Object value) {
        if (value == null) return "";
        String s = String.valueOf(value).replace("\"", "\"\"");
        return "\"" + s + "\"";
    }
}
