package com.school.controllers;

import com.school.dto.AdmissionApplicationRequest;
import com.school.dto.AdmissionEnquiryRequest;
import com.school.dto.AdmissionPaymentVerificationRequest;
import com.school.dto.AdmissionStatusUpdateRequest;
import com.school.dto.ApplicantRegistrationRequest;
import com.school.dto.EntranceExamScoreRequest;
import com.school.entities.Role;
import com.school.entities.User;
import com.school.repositories.UserRepository;
import com.school.services.AdmissionsService;
import jakarta.validation.Valid;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.RestClientException;

import java.util.Map;

@RestController
@RequestMapping(value = "/api/admissions", produces = "application/json")
public class AdmissionsController {
    private final AdmissionsService admissionsService;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public AdmissionsController(
            AdmissionsService admissionsService,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder) {
        this.admissionsService = admissionsService;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @GetMapping("/school-info")
    public ResponseEntity<?> getSchoolInfo() {
        return ResponseEntity.ok(admissionsService.getPublicSchoolInfo());
    }

    @PostMapping("/enquiries")
    public ResponseEntity<?> submitEnquiry(@Valid @RequestBody AdmissionEnquiryRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(admissionsService.createEnquiry(request));
    }

    @PostMapping("/accounts")
    public ResponseEntity<?> createApplicantAccount(@Valid @RequestBody ApplicantRegistrationRequest request) {
        String email = request.email().trim().toLowerCase(java.util.Locale.ROOT);
        if (userRepository.existsByUsername(email)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("message", "An account already exists for this email address. Please sign in."));
        }

        User applicant = new User();
        applicant.setUsername(email);
        applicant.setPassword(passwordEncoder.encode(request.password()));
        applicant.setFullName(request.fullName().trim());
        applicant.setRole(Role.APPLICANT);
        applicant.setStatus("ACTIVE");
        applicant.setEnabled(true);
        try {
            userRepository.saveAndFlush(applicant);
        } catch (DataIntegrityViolationException exception) {
            if (userRepository.existsByUsername(email)) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body(Map.of("message", "An account already exists for this email address. Please sign in."));
            }
            throw exception;
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message", "Applicant account created."));
    }

    @GetMapping("/applications/mine")
    public ResponseEntity<?> getMyApplication(@AuthenticationPrincipal UserDetails applicant) {
        return admissionsService.getApplicantApplication(applicant.getUsername())
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/applications/mine/all")
    public ResponseEntity<?> getMyApplications(@AuthenticationPrincipal UserDetails applicant) {
        return ResponseEntity.ok(admissionsService.getApplicantApplications(applicant.getUsername()));
    }

    @PostMapping("/applications")
    public ResponseEntity<?> createApplication(
            @AuthenticationPrincipal UserDetails applicant,
            @Valid @RequestBody AdmissionApplicationRequest request) {
        try {
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(admissionsService.createApplication(applicant.getUsername(), request));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        }
    }

    @PostMapping("/applications/{id}/checkout")
    public ResponseEntity<?> initializeApplicationPayment(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetails applicant) {
        try {
            return ResponseEntity.ok(admissionsService.initializeApplicationPayment(id, applicant.getUsername()));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        } catch (IllegalStateException exception) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("message", exception.getMessage()));
        } catch (RestClientException exception) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("message", "Paystack could not initialize the application payment. Please retry."));
        }
    }

    @PostMapping("/applications/verify")
    public ResponseEntity<?> verifyApplicationPayment(
            @AuthenticationPrincipal UserDetails applicant,
            @Valid @RequestBody AdmissionPaymentVerificationRequest request) {
        try {
            boolean verified = admissionsService.verifyApplicationPayment(request.reference(), applicant.getUsername());
            return verified
                    ? ResponseEntity.ok(Map.of("verified", true))
                    : ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED).body(Map.of("verified", false));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        } catch (IllegalStateException exception) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("message", exception.getMessage()));
        } catch (RestClientException exception) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("message", "Unable to verify the application payment. Please try again."));
        }
    }

    @GetMapping("/admin/applications")
    public ResponseEntity<?> getApplications(@RequestParam(defaultValue = "false") boolean archived) {
        return ResponseEntity.ok(admissionsService.getApplicationsForStaff(archived));
    }

    @PutMapping("/admin/applications/{id}")
    public ResponseEntity<?> updateApplicationDetails(
            @PathVariable Long id,
            @Valid @RequestBody AdmissionApplicationRequest request) {
        try {
            return ResponseEntity.ok(admissionsService.updateApplicationDetails(id, request));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        }
    }

    @PostMapping("/admin/applications/{id}/verify-payment")
    public ResponseEntity<?> verifyPendingApplicationPayment(@PathVariable Long id) {
        try {
            boolean verified = admissionsService.verifyPendingApplicationPayment(id);
            return ResponseEntity.ok(Map.of("verified", verified));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        } catch (IllegalStateException exception) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("message", exception.getMessage()));
        } catch (RestClientException exception) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("message", "Paystack could not verify this payment. Please try again."));
        }
    }

    @DeleteMapping("/admin/applications/{id}")
    public ResponseEntity<?> archiveApplication(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetails staff) {
        try {
            return ResponseEntity.ok(admissionsService.archiveApplication(id, staff.getUsername()));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        }
    }

    @PostMapping("/admin/applications/{id}/restore")
    public ResponseEntity<?> restoreApplication(@PathVariable Long id) {
        try {
            return ResponseEntity.ok(admissionsService.restoreApplication(id));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        }
    }

    @PatchMapping("/admin/applications/{id}/status")
    public ResponseEntity<?> updateApplicationStatus(
            @PathVariable Long id,
            @Valid @RequestBody AdmissionStatusUpdateRequest request) {
        try {
            return ResponseEntity.ok(admissionsService.updateApplicationStatus(id, request.status()));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        }
    }

    @PostMapping("/admin/applications/{id}/entrance-exam")
    public ResponseEntity<?> recordEntranceExamScore(
            @PathVariable Long id,
            @Valid @RequestBody EntranceExamScoreRequest request) {
        try {
            return ResponseEntity.ok(admissionsService.recordEntranceExamScore(id, request.score()));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        }
    }

    @PostMapping("/admin/applications/{id}/enroll")
    public ResponseEntity<?> confirmEnrollment(@PathVariable Long id) {
        try {
            admissionsService.confirmEnrollment(id);
            return ResponseEntity.ok(admissionsService.sendEnrollmentNotifications(id));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        }
    }

    @PostMapping("/admin/applications/{id}/enrollment-notifications")
    public ResponseEntity<?> retryEnrollmentNotifications(@PathVariable Long id) {
        try {
            return ResponseEntity.ok(admissionsService.sendEnrollmentNotifications(id));
        } catch (IllegalArgumentException exception) {
            return ResponseEntity.badRequest().body(Map.of("message", exception.getMessage()));
        }
    }

    @GetMapping("/admin/enquiries")
    public ResponseEntity<?> getEnquiries() {
        return ResponseEntity.ok(admissionsService.getEnquiriesForStaff());
    }

}
