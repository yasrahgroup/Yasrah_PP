package com.project.modules.procurement.application.service;

import org.springframework.stereotype.Component;

import java.util.concurrent.atomic.AtomicLong;

@Component
public class ProcurementNumberGenerator {

    private final AtomicLong seq = new AtomicLong(System.currentTimeMillis() % 100000);

    private String next(String prefix) {
        return prefix + "-" + Long.toString(System.currentTimeMillis(), 36).toUpperCase() + "-" + seq.incrementAndGet();
    }

    public String nextPrNumber() { return next("PR"); }
    public String nextQuotationNumber() { return next("SQ"); }
    public String nextPoNumber() { return next("PO"); }
    public String nextGrnNumber() { return next("GRN"); }
    public String nextInspectionNumber() { return next("IQC"); }
    public String nextReturnNumber() { return next("RET"); }
}
