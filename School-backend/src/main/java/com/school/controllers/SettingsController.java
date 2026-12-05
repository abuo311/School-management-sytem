package com.school.controllers;

import com.school.entities.SchoolSettings;
import com.school.entities.SchoolActivityData;
import com.school.dto.SchoolBrandingDto;
import com.school.repositories.SettingsRepository;
import com.school.services.SchoolBrandingService;
import com.school.services.SystemResetService;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.*;
import org.springframework.beans.factory.annotation.Value;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Optional;
import java.util.Map;
import java.util.Locale;
import java.util.Objects;
import java.util.List;

@RestController
@RequestMapping("/api/settings")
@CrossOrigin(origins = "https://school-management-sytem-seven.vercel.app/:5173")
public class SettingsController {

    private static final int MAX_BACKGROUND_DATA_LENGTH = 3_000_000;

    private final SettingsRepository settingsRepository;
    private final SchoolBrandingService schoolBrandingService;
    private final SystemResetService systemResetService;
    private final BigDecimal defaultApplicationFee;

    public SettingsController(SettingsRepository settingsRepository, SchoolBrandingService schoolBrandingService,
                              SystemResetService systemResetService,
                              @Value("${admissions.application-fee:200.00}") BigDecimal defaultApplicationFee) {
        this.settingsRepository = settingsRepository;
        this.schoolBrandingService = schoolBrandingService;
        this.systemResetService = systemResetService;
        this.defaultApplicationFee = validateApplicationFee(defaultApplicationFee);
    }

    @GetMapping
    public SchoolSettings getSettings() {
        SchoolSettings settings = settingsRepository.findFirstByOrderByIdAsc()
                .orElseGet(SchoolSettings::new);
        if (settings.getApplicationFee() == null) {
            settings.setApplicationFee(defaultApplicationFee);
        }
        return settings;
    }

    @GetMapping("/branding")
    public SchoolBrandingDto getBranding() {
        return schoolBrandingService.getBranding();
    }

    @PostMapping
    public SchoolSettings updateSettings(@RequestBody SchoolSettings settings) {
        settings.setAdmissionsBackgroundUrl(
                validateBackgroundImage(settings.getAdmissionsBackgroundUrl(), "Admissions background"));
        settings.setAboutBackgroundUrl(
                validateBackgroundImage(settings.getAboutBackgroundUrl(), "About section background"));
        settings.setEnquiryBackgroundUrl(
                validateBackgroundImage(settings.getEnquiryBackgroundUrl(), "Enquiries section background"));
        settings.setApplicationBackgroundUrl(
                validateBackgroundImage(settings.getApplicationBackgroundUrl(), "Application background"));
        normalizeActivities(settings.getActivities());
        if (settings.getApplicationFee() != null) {
            settings.setApplicationFee(validateApplicationFee(settings.getApplicationFee()));
        }
        Optional<SchoolSettings> existingOpt = settingsRepository.findFirstByOrderByIdAsc();

        if (existingOpt.isPresent()) {
            SchoolSettings existing = existingOpt.get();

            // 1. Update Basic Identity Fields
            String previousSchoolName = existing.getSchoolName();
            String previousStudentIdPrefix = existing.getStudentIdPrefix();
            String requestedStudentIdPrefix = settings.getStudentIdPrefix();
            boolean schoolNameChanged = !Objects.equals(previousSchoolName, settings.getSchoolName());
            boolean prefixUnchanged = requestedStudentIdPrefix == null
                    || requestedStudentIdPrefix.equalsIgnoreCase(previousStudentIdPrefix == null
                            ? ""
                            : previousStudentIdPrefix);
            boolean prefixTracksSchoolName = previousStudentIdPrefix != null
                    && previousStudentIdPrefix.equals(deriveStudentIdPrefix(previousSchoolName));

            existing.setSchoolName(settings.getSchoolName());
            if (schoolNameChanged && prefixUnchanged && prefixTracksSchoolName) {
                existing.setStudentIdPrefix(deriveStudentIdPrefix(settings.getSchoolName()));
            } else if (requestedStudentIdPrefix != null) {
                existing.setStudentIdPrefix(validateStudentIdPrefix(requestedStudentIdPrefix));
            } else if (previousStudentIdPrefix == null || previousStudentIdPrefix.isBlank()) {
                existing.setStudentIdPrefix(deriveStudentIdPrefix(settings.getSchoolName()));
            }
            existing.setMotto(settings.getMotto());
            existing.setAddress(settings.getAddress());
            existing.setPhone(settings.getPhone());
            existing.setEmail(settings.getEmail());

            // 2. Update Academic Context
            existing.setAcademicYear(settings.getAcademicYear());
            existing.setCurrentTerm(settings.getCurrentTerm());
            existing.setHeadMasterName(settings.getHeadMasterName());
            existing.setHeadMasterRemark(settings.getHeadMasterRemark());
            existing.setTeacherRemark(settings.getTeacherRemark());
            existing.setNextTermBegins(settings.getNextTermBegins());
            existing.setNextTermFees(settings.getNextTermFees());
            if (settings.getApplicationFee() != null) {
                existing.setApplicationFee(settings.getApplicationFee());
            } else if (existing.getApplicationFee() == null) {
                existing.setApplicationFee(defaultApplicationFee);
            }
            existing.setReportSmsTemplate(settings.getReportSmsTemplate());
            if (settings.getCanteenFeeAmount() != null) {
                existing.setCanteenFeeAmount(settings.getCanteenFeeAmount());
            }
            if (settings.getCanteenFeeFrequency() != null) {
                existing.setCanteenFeeFrequency(settings.getCanteenFeeFrequency());
            }

            // 3. Update Global Images
            existing.setLogoUrl(settings.getLogoUrl());
            existing.setAdmissionsBackgroundUrl(settings.getAdmissionsBackgroundUrl());
            existing.setAboutBackgroundUrl(settings.getAboutBackgroundUrl());
            existing.setEnquiryBackgroundUrl(settings.getEnquiryBackgroundUrl());
            existing.setApplicationBackgroundUrl(settings.getApplicationBackgroundUrl());
            existing.setHeadTeacherSign(settings.getHeadTeacherSign());
            existing.setSchoolStamp(settings.getSchoolStamp());

            // 4. SYNC COLLECTION: This handles the multiple Form Masters correctly
            existing.getFormMasters().clear(); // Deletes old entries in form_masters_list
            if (settings.getFormMasters() != null) {
                existing.getFormMasters().addAll(settings.getFormMasters()); // Adds new entries
            }

            // 5. SYNC STAFF REMARKS COLLECTION
            existing.getStaffRemarks().clear(); // Deletes old entries in staff_remarks_list
            if (settings.getStaffRemarks() != null) {
                existing.getStaffRemarks().addAll(settings.getStaffRemarks()); // Adds new entries
            }

            existing.getActivities().clear();
            if (settings.getActivities() != null) {
                existing.getActivities().addAll(settings.getActivities());
            }

            return settingsRepository.save(existing);
        } else {
            // Very first time setup
            settings.setId(1L);
            if (settings.getApplicationFee() == null) {
                settings.setApplicationFee(defaultApplicationFee);
            }
            settings.setStudentIdPrefix(settings.getStudentIdPrefix() == null
                    ? deriveStudentIdPrefix(settings.getSchoolName())
                    : validateStudentIdPrefix(settings.getStudentIdPrefix()));
            if (settings.getActivities() == null) {
                settings.setActivities(new ArrayList<>());
            }
            return settingsRepository.save(settings);
        }
    }

    private void normalizeActivities(List<SchoolActivityData> activities) {
        if (activities == null) {
            return;
        }
        for (SchoolActivityData activity : activities) {
            if (activity == null || activity.getTitle() == null || activity.getTitle().isBlank()
                    || activity.getTitle().trim().length() > 120) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Each school activity must have a title of 1 to 120 characters.");
            }
            if (activity.getDescription() != null && activity.getDescription().length() > 1500) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "School activity descriptions must be 1,500 characters or fewer.");
            }
            activity.setTitle(activity.getTitle().trim());
            activity.setDescription(activity.getDescription() == null || activity.getDescription().isBlank()
                    ? null
                    : activity.getDescription().trim());
            activity.setImageUrl(validateBackgroundImage(activity.getImageUrl(), "School activity image"));
        }
    }

    private String validateStudentIdPrefix(String prefix) {
        String normalized = prefix.trim().toUpperCase(Locale.ROOT);
        if (!normalized.matches("[A-Z0-9]{1,10}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Student ID prefix must contain 1 to 10 letters or numbers.");
        }
        return normalized;
    }

    private String deriveStudentIdPrefix(String schoolName) {
        String[] words = (schoolName == null ? "" : schoolName.toUpperCase(Locale.ROOT))
                .split("[^A-Z0-9]+");
        StringBuilder prefix = new StringBuilder();
        int wordCount = 0;
        String onlyWord = "";
        for (String word : words) {
            if (!word.isEmpty()) {
                wordCount++;
                onlyWord = word;
                if (prefix.length() < 10) {
                    prefix.append(word.charAt(0));
                }
            }
        }
        if (wordCount == 1) {
            return onlyWord.substring(0, Math.min(3, onlyWord.length()));
        }
        return prefix.length() == 0 ? "SCH" : prefix.toString();
    }

    private String validateBackgroundImage(String imageData, String fieldName) {
        if (imageData == null || imageData.isBlank()) {
            return null;
        }
        if (imageData.length() > MAX_BACKGROUND_DATA_LENGTH
                || !imageData.matches("data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    fieldName + " must be a JPEG, PNG, or WebP image smaller than 3 MB.");
        }
        return imageData;
    }

    private BigDecimal validateApplicationFee(BigDecimal fee) {
        if (fee == null || fee.signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The admissions application fee must be greater than zero.");
        }
        BigDecimal normalized;
        try {
            normalized = fee.setScale(2, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The admissions application fee must use no more than two decimals.", exception);
        }
        if (normalized.compareTo(new BigDecimal("9999999999.99")) > 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The admissions application fee is above the supported maximum.");
        }
        return normalized;
    }

    @PostMapping("/reset-system")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN', 'ADMIN', 'DIRECTOR')")
    public ResponseEntity<?> resetSystem(@RequestBody(required = false) Map<String, String> confirmation) {
        if (confirmation == null || !"RESET".equalsIgnoreCase(confirmation.get("confirmation"))) {
            return ResponseEntity.badRequest().body("Type RESET to confirm the system reset.");
        }

        systemResetService.resetAllSystemData();
        return ResponseEntity.ok(Map.of(
                "message", "System data was reset and school settings restored to defaults.",
                "settings", systemResetService.getDefaultSettings()
        ));
    }
}