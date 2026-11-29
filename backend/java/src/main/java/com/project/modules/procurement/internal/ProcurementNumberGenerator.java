package com.project.modules.procurement.internal;

import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

/**
 * Internal PO number generator. Must not be accessed outside the procurement module.
 */
@Component("procurementInternalNumberGenerator")
public class ProcurementNumberGenerator {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.BASIC_ISO_DATE;

    public String nextPoNumber() {
        String datePart = LocalDate.now().format(DATE_FMT);
        String suffix = UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        return "PO-PROC-" + datePart + "-" + suffix;
    }
}
