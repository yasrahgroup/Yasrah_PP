package com.project.modules.sitesurvey.application.service;

import com.project.modules.platformsettings.domain.exception.ResourceNotFoundException;
import com.project.modules.sitesurvey.domain.model.*;
import com.project.modules.sitesurvey.infrastructure.repository.*;
import com.project.modules.tenancy.api.TenantContext;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class SiteSurveyService {

    private static final BigDecimal SQFT_PER_M2 = new BigDecimal("10.7639104");

    private final SiteSurveyRepository surveyRepo;
    private final SiteSurveyOpeningRepository openingRepo;
    private final SiteSurveyAttachmentRepository attachmentRepo;

    public SiteSurveyService(
            SiteSurveyRepository surveyRepo,
            SiteSurveyOpeningRepository openingRepo,
            SiteSurveyAttachmentRepository attachmentRepo
    ) {
        this.surveyRepo = surveyRepo;
        this.openingRepo = openingRepo;
        this.attachmentRepo = attachmentRepo;
    }

    private String actor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null ? auth.getName() : "system";
    }

    public List<SiteSurveyEntity> listSurveys() {
        return surveyRepo.findByTenantIdOrderByCreatedAtDesc(TenantContext.currentOrDefault());
    }

    public record SurveyDetail(
            SiteSurveyEntity survey,
            List<SiteSurveyOpeningEntity> openings,
            List<SiteSurveyAttachmentEntity> attachments
    ) {}

    public SurveyDetail getSurvey(UUID id) {
        SiteSurveyEntity s = surveyRepo.findByIdAndTenantId(id, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Site survey not found"));
        return new SurveyDetail(
                s,
                openingRepo.findBySurveyIdAndRevisionOrderByOpeningCodeAsc(s.getId(), s.getCurrentRevision()),
                attachmentRepo.findBySurveyIdOrderByUploadedAtDesc(s.getId())
        );
    }

    @Transactional
    public SiteSurveyEntity createSurvey(
            UUID customerId, UUID projectId, String siteName, String siteAddress,
            String siteContactName, String siteContactPhone, Instant scheduledDate, String assignedTo, String notes
    ) {
        SiteSurveyEntity s = new SiteSurveyEntity();
        s.setTenantId(TenantContext.currentOrDefault());
        s.setSurveyNo("SRV-" + Long.toString(System.currentTimeMillis(), 36).toUpperCase());
        s.setCustomerId(customerId);
        s.setProjectId(projectId);
        s.setSiteName(siteName);
        s.setSiteAddress(siteAddress);
        s.setSiteContactName(siteContactName);
        s.setSiteContactPhone(siteContactPhone);
        s.setScheduledDate(scheduledDate);
        s.setAssignedTo(assignedTo);
        s.setNotes(notes);
        return surveyRepo.save(s);
    }

    @Transactional
    public SiteSurveyOpeningEntity addOpening(
            UUID surveyId, String openingCode, String floorLocation,
            BigDecimal width, BigDecimal height, String unit, BigDecimal thicknessMm,
            String glassType, String glassSpec, int quantity, String drawingUrl, String notes
    ) {
        SiteSurveyEntity s = surveyRepo.findByIdAndTenantId(surveyId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Site survey not found"));
        String u = unit != null ? unit.toUpperCase() : "MM";
        BigDecimal widthM = toMeters(width, u);
        BigDecimal heightM = toMeters(height, u);
        int qty = Math.max(1, quantity);
        BigDecimal areaM2 = widthM.multiply(heightM).multiply(BigDecimal.valueOf(qty)).setScale(4, RoundingMode.HALF_UP);
        BigDecimal areaSqft = areaM2.multiply(SQFT_PER_M2).setScale(4, RoundingMode.HALF_UP);

        SiteSurveyOpeningEntity o = new SiteSurveyOpeningEntity();
        o.setTenantId(s.getTenantId());
        o.setSurveyId(s.getId());
        o.setRevision(s.getCurrentRevision());
        o.setOpeningCode(openingCode);
        o.setFloorLocation(floorLocation);
        o.setWidth(width);
        o.setHeight(height);
        o.setUnit(u);
        o.setThicknessMm(thicknessMm != null ? thicknessMm : BigDecimal.TEN);
        o.setGlassType(glassType != null ? glassType : "TEMPERED_CLEAR");
        o.setGlassSpec(glassSpec);
        o.setQuantity(qty);
        o.setAreaM2(areaM2);
        o.setAreaSqft(areaSqft);
        o.setDrawingUrl(drawingUrl);
        o.setNotes(notes);
        if ("SCHEDULED".equals(s.getStatus())) {
            s.setStatus("IN_PROGRESS");
            surveyRepo.save(s);
        }
        return openingRepo.save(o);
    }

    private BigDecimal toMeters(BigDecimal val, String unit) {
        return switch (unit) {
            case "M" -> val;
            case "CM" -> val.divide(BigDecimal.valueOf(100), 6, RoundingMode.HALF_UP);
            case "INCH" -> val.multiply(new BigDecimal("0.0254"));
            case "FT" -> val.multiply(new BigDecimal("0.3048"));
            default -> val.divide(BigDecimal.valueOf(1000), 6, RoundingMode.HALF_UP); // MM
        };
    }

    @Transactional
    public SiteSurveyAttachmentEntity addAttachment(UUID surveyId, String title, String fileType, String fileUrl) {
        SiteSurveyEntity s = surveyRepo.findByIdAndTenantId(surveyId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Site survey not found"));
        SiteSurveyAttachmentEntity a = new SiteSurveyAttachmentEntity();
        a.setTenantId(s.getTenantId());
        a.setSurveyId(s.getId());
        a.setTitle(title);
        a.setFileType(fileType != null ? fileType : "DRAWING");
        a.setFileUrl(fileUrl);
        a.setUploadedBy(actor());
        return attachmentRepo.save(a);
    }

    @Transactional
    public SiteSurveyEntity createNewRevision(UUID surveyId) {
        SiteSurveyEntity s = surveyRepo.findByIdAndTenantId(surveyId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Site survey not found"));
        int oldRev = s.getCurrentRevision();
        int newRev = oldRev + 1;
        List<SiteSurveyOpeningEntity> existing = openingRepo.findBySurveyIdAndRevisionOrderByOpeningCodeAsc(s.getId(), oldRev);
        for (SiteSurveyOpeningEntity prev : existing) {
            SiteSurveyOpeningEntity copy = new SiteSurveyOpeningEntity();
            copy.setTenantId(prev.getTenantId());
            copy.setSurveyId(prev.getSurveyId());
            copy.setRevision(newRev);
            copy.setOpeningCode(prev.getOpeningCode());
            copy.setFloorLocation(prev.getFloorLocation());
            copy.setWidth(prev.getWidth());
            copy.setHeight(prev.getHeight());
            copy.setUnit(prev.getUnit());
            copy.setThicknessMm(prev.getThicknessMm());
            copy.setGlassType(prev.getGlassType());
            copy.setGlassSpec(prev.getGlassSpec());
            copy.setQuantity(prev.getQuantity());
            copy.setAreaM2(prev.getAreaM2());
            copy.setAreaSqft(prev.getAreaSqft());
            copy.setDrawingUrl(prev.getDrawingUrl());
            copy.setNotes(prev.getNotes());
            openingRepo.save(copy);
        }
        s.setCurrentRevision(newRev);
        s.setStatus("REVISION_REQUIRED");
        return surveyRepo.save(s);
    }

    @Transactional
    public SiteSurveyEntity submitSurvey(UUID surveyId) {
        SiteSurveyEntity s = surveyRepo.findByIdAndTenantId(surveyId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Site survey not found"));
        s.setStatus("SUBMITTED");
        return surveyRepo.save(s);
    }

    @Transactional
    public SiteSurveyEntity verifySurvey(UUID surveyId) {
        SiteSurveyEntity s = surveyRepo.findByIdAndTenantId(surveyId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Site survey not found"));
        s.setStatus("VERIFIED");
        s.setVerifiedBy(actor());
        s.setVerifiedAt(Instant.now());
        return surveyRepo.save(s);
    }

    @Transactional
    public SiteSurveyEntity approveSurvey(UUID surveyId) {
        SiteSurveyEntity s = surveyRepo.findByIdAndTenantId(surveyId, TenantContext.currentOrDefault())
                .orElseThrow(() -> new ResourceNotFoundException("Site survey not found"));
        s.setStatus("APPROVED");
        s.setApprovedBy(actor());
        s.setApprovedAt(Instant.now());
        return surveyRepo.save(s);
    }
}
