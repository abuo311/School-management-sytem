package com.school.services;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.school.dto.AdmissionApplicationDto;
import com.school.dto.AdmissionApplicationRequest;
import com.school.dto.AdmissionEnquiryDto;
import com.school.dto.AdmissionEnquiryRequest;
import com.school.dto.PaystackInitializeResponse;
import com.school.dto.PublicSchoolActivityDto;
import com.school.dto.PublicSchoolInfoDto;
import com.school.entities.AdmissionApplication;
import com.school.entities.AdmissionEnquiry;
import com.school.entities.AdmissionPayment;
import com.school.entities.Role;
import com.school.entities.SchoolClass;
import com.school.entities.SchoolSettings;
import com.school.entities.Student;
import com.school.repositories.AdmissionApplicationRepository;
import com.school.repositories.AdmissionEnquiryRepository;
import com.school.repositories.AdmissionPaymentRepository;
import com.school.repositories.ClassRepository;
import com.school.repositories.SettingsRepository;
import com.school.repositories.UserRepository;
import com.school.util.GenderValues;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.mail.MailException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Base64;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class AdmissionsService {
    private static final BigDecimal ENTRANCE_EXAM_PASS_MARK = new BigDecimal("50.00");
    private static final int MAX_PROFILE_PHOTO_BYTES = 2 * 1024 * 1024;
    private static final String PROFILE_PHOTO_PREFIX = "data:image/";

    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final AdmissionApplicationRepository applicationRepository;
    private final AdmissionEnquiryRepository enquiryRepository;
    private final AdmissionPaymentRepository paymentRepository;
    private final ClassRepository classRepository;
    private final SettingsRepository settingsRepository;
    private final UserRepository userRepository;
    private final StudentService studentService;
    private final EmailService emailService;
    private final SmsService smsService;
    private final BigDecimal applicationFee;
    private final String currency;
    private final String secretKey;
    private final String callbackUrl;

    public AdmissionsService(
            RestClient.Builder restClientBuilder,
            ObjectMapper objectMapper,
            AdmissionApplicationRepository applicationRepository,
            AdmissionEnquiryRepository enquiryRepository,
            AdmissionPaymentRepository paymentRepository,
            ClassRepository classRepository,
            SettingsRepository settingsRepository,
            UserRepository userRepository,
            StudentService studentService,
            EmailService emailService,
            SmsService smsService,
            @Value("${admissions.application-fee:200.00}") BigDecimal applicationFee,
            @Value("${paystack.currency:GHS}") String currency,
            @Value("${paystack.secret-key:}") String secretKey,
            @Value("${paystack.admissions-callback-url:https://school-management-sytem-seven.vercel.app/apply}") String callbackUrl) {
        this.restClient = restClientBuilder.baseUrl("https://api.paystack.co").build();
        this.objectMapper = objectMapper;
        this.applicationRepository = applicationRepository;
        this.enquiryRepository = enquiryRepository;
        this.paymentRepository = paymentRepository;
        this.classRepository = classRepository;
        this.settingsRepository = settingsRepository;
        this.userRepository = userRepository;
        this.studentService = studentService;
        this.emailService = emailService;
        this.smsService = smsService;
        this.applicationFee = validateApplicationFee(applicationFee);
        String normalizedCurrency = currency == null ? "" : currency.trim().toUpperCase(Locale.ROOT);
        if (!normalizedCurrency.matches("[A-Z]{3}")) {
            throw new IllegalArgumentException("Paystack currency must be a three-letter currency code.");
        }
        this.currency = normalizedCurrency;
        this.secretKey = secretKey == null ? "" : secretKey.trim();
        this.callbackUrl = callbackUrl;
    }

    private BigDecimal validateApplicationFee(BigDecimal fee) {
        if (fee == null || fee.signum() <= 0) {
            throw new IllegalArgumentException("The admissions application fee must be greater than zero.");
        }
        BigDecimal normalizedFee;
        try {
            normalizedFee = fee.setScale(2, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException exception) {
            throw new IllegalArgumentException(
                    "The admissions application fee must use no more than two decimals.", exception);
        }
        if (normalizedFee.compareTo(new BigDecimal("9999999999.99")) > 0) {
            throw new IllegalArgumentException("The admissions application fee is above the supported maximum.");
        }
        return normalizedFee;
    }

    private BigDecimal effectiveApplicationFee(SchoolSettings settings) {
        return settings.getApplicationFee() == null
                ? applicationFee
                : validateApplicationFee(settings.getApplicationFee());
    }

    @Transactional(readOnly = true)
    public PublicSchoolInfoDto getPublicSchoolInfo() {
        SchoolSettings settings = settingsRepository.findFirstByOrderByIdAsc().orElseGet(SchoolSettings::new);
        List<String> classes = classRepository.findAllByOrderByClassNameAsc().stream()
                .map(schoolClass -> schoolClass.getClassName())
                .toList();
        return new PublicSchoolInfoDto(
                settings.getSchoolName(),
                settings.getMotto(),
                settings.getAddress(),
                settings.getPhone(),
                settings.getEmail(),
                settings.getAcademicYear(),
                settings.getCurrentTerm(),
                settings.getHeadMasterName(),
                settings.getLogoUrl(),
                settings.getAdmissionsBackgroundUrl(),
                settings.getAboutBackgroundUrl(),
                settings.getEnquiryBackgroundUrl(),
                settings.getApplicationBackgroundUrl(),
                classes,
                effectiveApplicationFee(settings),
                currency,
                settings.getActivities() == null
                        ? List.of()
                        : settings.getActivities().stream()
                                .filter(activity -> activity.getTitle() != null && !activity.getTitle().isBlank())
                                .map(activity -> new PublicSchoolActivityDto(
                                        activity.getTitle(),
                                        activity.getDescription(),
                                        activity.getImageUrl()))
                                .toList());
    }

    @Transactional
    public AdmissionEnquiryDto createEnquiry(AdmissionEnquiryRequest request) {
        AdmissionEnquiry enquiry = new AdmissionEnquiry();
        enquiry.setName(request.name().trim());
        enquiry.setEmail(request.email().trim().toLowerCase(Locale.ROOT));
        enquiry.setPhone(normalizeOptional(request.phone()));
        enquiry.setSubject(request.subject().trim());
        enquiry.setMessage(request.message().trim());
        enquiry.setStatus("NEW");
        enquiry.setCreatedAt(LocalDateTime.now());
        return toDto(enquiryRepository.save(enquiry));
    }

    @Transactional
    public AdmissionApplicationDto createApplication(String username, AdmissionApplicationRequest request) {
        var applicant = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalArgumentException("Applicant account was not found."));
        if (applicant.getRole() != Role.APPLICANT) {
            throw new IllegalArgumentException("Only applicant accounts can submit applications.");
        }
        String requestedClass = validateClassApplyingFor(request.classApplyingFor());

        AdmissionApplication application = new AdmissionApplication();
        application.setApplicationReference("ADM-" + UUID.randomUUID());
        application.setApplicant(applicant);
        application.setStudentName(request.studentName().trim());
        application.setGender(GenderValues.normalize(request.gender()));
        application.setProfilePhoto(validateProfilePhoto(request.profilePhoto()));
        application.setDateOfBirth(request.dateOfBirth());
        application.setClassApplyingFor(requestedClass);
        application.setPreviousSchool(normalizeOptional(request.previousSchool()));
        application.setGuardianName(request.guardianName().trim());
        application.setGuardianPhone(request.guardianPhone().trim());
        application.setGuardianRelationship(request.guardianRelationship().trim());
        application.setNotes(normalizeOptional(request.notes()));
        SchoolSettings settings = settingsRepository.findFirstByOrderByIdAsc().orElseGet(SchoolSettings::new);
        application.setApplicationFee(effectiveApplicationFee(settings));
        application.setCurrency(currency);
        application.setStatus("PENDING_PAYMENT");
        application.setCreatedAt(LocalDateTime.now());
        return toDto(applicationRepository.save(application));
    }

    @Transactional(readOnly = true)
    public java.util.Optional<AdmissionApplicationDto> getApplicantApplication(String username) {
        return applicationRepository.findFirstByApplicant_UsernameAndArchivedAtIsNullOrderByCreatedAtDesc(username)
                .map(this::toDto);
    }

    @Transactional(readOnly = true)
    public List<AdmissionApplicationDto> getApplicantApplications(String username) {
        return applicationRepository.findAllByApplicant_UsernameAndArchivedAtIsNullOrderByCreatedAtDesc(username)
                .stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public PaystackInitializeResponse initializeApplicationPayment(Long applicationId, String username) {
        requireConfigured();
        AdmissionApplication application = applicationRepository.findByIdForUpdate(applicationId)
                .orElseThrow(() -> new IllegalArgumentException("Application was not found."));
        ensureApplicationOwner(application, username);
        if (!"PENDING_PAYMENT".equals(application.getStatus())) {
            throw new IllegalArgumentException("Only applications awaiting payment can be checked out.");
        }
        if (application.getPaymentReference() != null && application.getAuthorizationUrl() != null) {
            AdmissionPayment currentPayment = paymentRepository.findByReference(application.getPaymentReference())
                    .orElse(null);
            if (currentPayment != null && "PENDING".equals(currentPayment.getStatus())
                    && currentPayment.getAuthorizationUrl() != null) {
                return new PaystackInitializeResponse(
                        currentPayment.getAuthorizationUrl(), currentPayment.getReference());
            }
        }

        String reference = "ADM-PAY-" + UUID.randomUUID();
        AdmissionPayment payment = new AdmissionPayment();
        payment.setApplication(application);
        payment.setReference(reference);
        payment.setAmount(application.getApplicationFee());
        payment.setCurrency(application.getCurrency());
        payment.setStatus("PENDING");
        payment.setCreatedAt(LocalDateTime.now());
        paymentRepository.save(payment);

        application.setPaymentReference(reference);
        application.setAuthorizationUrl(null);
        applicationRepository.save(application);

        Map<String, Object> requestBody = new HashMap<>();
        requestBody.put("email", username);
        requestBody.put("amount", payment.getAmount().movePointRight(2).longValueExact());
        requestBody.put("currency", payment.getCurrency());
        requestBody.put("reference", reference);
        requestBody.put("callback_url", callbackUrl);
        requestBody.put("metadata", Map.of(
                "applicationReference", application.getApplicationReference(),
                "applicationId", application.getId()));

        JsonNode response = restClient.post()
                .uri("/transaction/initialize")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + secretKey)
                .body(requestBody)
                .retrieve()
                .body(JsonNode.class);
        if (response == null || !response.path("status").asBoolean(false)
                || response.path("data").path("authorization_url").asText().isBlank()) {
            throw new IllegalStateException("Paystack could not initialize this application payment.");
        }
        payment.setAuthorizationUrl(response.path("data").path("authorization_url").asText());
        application.setAuthorizationUrl(payment.getAuthorizationUrl());
        paymentRepository.save(payment);
        applicationRepository.save(application);
        return new PaystackInitializeResponse(payment.getAuthorizationUrl(), reference);
    }

    @Transactional
    public boolean verifyApplicationPayment(String reference, String applicantUsername) {
        requireConfigured();
        if (reference == null || reference.isBlank()) {
            throw new IllegalArgumentException("Application payment reference is required.");
        }
        AdmissionPayment payment = paymentRepository.findByReference(reference)
                .orElseThrow(() -> new IllegalArgumentException("Application payment reference was not found."));
        AdmissionApplication application = payment.getApplication();
        if (applicantUsername != null && !application.getApplicant().getUsername().equalsIgnoreCase(applicantUsername)) {
            throw new IllegalArgumentException("This payment does not belong to your applicant account.");
        }
        if ("SUCCESS".equals(payment.getStatus())) {
            return true;
        }
        if (!"PENDING".equals(payment.getStatus()) || !"PENDING_PAYMENT".equals(application.getStatus())) {
            return false;
        }

        JsonNode response = restClient.get()
                .uri("/transaction/verify/{reference}", reference)
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + secretKey)
                .retrieve()
                .body(JsonNode.class);
        JsonNode data = response == null ? null : response.path("data");
        if (data == null) {
            return false;
        }
        String providerStatus = data.path("status").asText();
        if (!"success".equalsIgnoreCase(providerStatus)) {
            if ("failed".equalsIgnoreCase(providerStatus) || "abandoned".equalsIgnoreCase(providerStatus)) {
                markPaymentFailed(reference, application.getId(), "FAILED");
            }
            return false;
        }
        long expectedAmount = payment.getAmount().movePointRight(2).longValueExact();
        boolean paymentMatches = reference.equals(data.path("reference").asText())
                && payment.getCurrency().equalsIgnoreCase(data.path("currency").asText())
                && data.path("amount").asLong(-1) == expectedAmount;
        if (!paymentMatches) {
            markPaymentFailed(reference, application.getId(), "INVALID");
            return false;
        }

        AdmissionApplication lockedApplication = applicationRepository.findByIdForUpdate(application.getId())
                .orElseThrow(() -> new IllegalArgumentException("Application was not found."));
        AdmissionPayment lockedPayment = paymentRepository.findByReferenceForUpdate(reference)
                .orElseThrow(() -> new IllegalArgumentException("Application payment reference was not found."));
        if ("SUCCESS".equals(lockedPayment.getStatus())) {
            return true;
        }
        if (!"PENDING".equals(lockedPayment.getStatus())
                || !"PENDING_PAYMENT".equals(lockedApplication.getStatus())) {
            lockedPayment.setStatus("DUPLICATE_SUCCESS");
            lockedPayment.setPaidAt(LocalDateTime.now());
            paymentRepository.save(lockedPayment);
            return true;
        }

        LocalDateTime paidAt = LocalDateTime.now();
        lockedPayment.setStatus("SUCCESS");
        lockedPayment.setPaidAt(paidAt);
        lockedApplication.setStatus("SUBMITTED");
        lockedApplication.setPaidAt(paidAt);
        paymentRepository.save(lockedPayment);
        applicationRepository.save(lockedApplication);
        return true;
    }

    @Transactional(readOnly = true)
    public boolean isApplicationPaymentReference(String reference) {
        return reference != null && paymentRepository.findByReference(reference).isPresent();
    }

    @Transactional
    public boolean handleApplicationPaymentWebhook(String rawBody) throws Exception {
        JsonNode event = objectMapper.readTree(rawBody);
        if (!"charge.success".equals(event.path("event").asText())) {
            return false;
        }
        String reference = event.path("data").path("reference").asText();
        if (isApplicationPaymentReference(reference)) {
            verifyApplicationPayment(reference, null);
            return true;
        }
        return false;
    }

    @Transactional(readOnly = true)
    public List<AdmissionApplicationDto> getApplicationsForStaff(boolean archived) {
        List<AdmissionApplication> applications = archived
                ? applicationRepository.findAllByArchivedAtIsNotNullOrderByCreatedAtDesc()
                : applicationRepository.findAllByArchivedAtIsNullOrderByCreatedAtDesc();
        return applications.stream().map(this::toDto).toList();
    }

    @Transactional
    public AdmissionApplicationDto updateApplicationDetails(Long id, AdmissionApplicationRequest request) {
        AdmissionApplication application = applicationRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Application was not found."));
        if (application.getArchivedAt() != null) {
            throw new IllegalArgumentException("Restore this application before editing it.");
        }
        if ("ENROLLED".equals(application.getStatus())) {
            throw new IllegalArgumentException("Enrolled applications cannot be edited.");
        }
        String requestedClass = request.classApplyingFor().trim();
        if (application.getEntranceExamScore() != null
                && !application.getClassApplyingFor().equalsIgnoreCase(requestedClass)) {
            throw new IllegalArgumentException("The class cannot be changed after an entrance exam has been recorded.");
        }

        application.setStudentName(request.studentName().trim());
        application.setGender(GenderValues.normalize(request.gender()));
        application.setProfilePhoto(validateProfilePhoto(request.profilePhoto()));
        application.setDateOfBirth(request.dateOfBirth());
        application.setClassApplyingFor(validateClassApplyingFor(requestedClass));
        application.setPreviousSchool(normalizeOptional(request.previousSchool()));
        application.setGuardianName(request.guardianName().trim());
        application.setGuardianPhone(request.guardianPhone().trim());
        application.setGuardianRelationship(request.guardianRelationship().trim());
        application.setNotes(normalizeOptional(request.notes()));
        return toDto(applicationRepository.save(application));
    }

    @Transactional
    public AdmissionApplicationDto archiveApplication(Long id, String staffUsername) {
        if (staffUsername == null || staffUsername.isBlank()) {
            throw new IllegalArgumentException("A signed-in staff account is required to archive an application.");
        }
        AdmissionApplication application = applicationRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Application was not found."));
        if ("ENROLLED".equals(application.getStatus())) {
            throw new IllegalArgumentException("An enrolled student application cannot be archived.");
        }
        if (application.getArchivedAt() == null) {
            application.setArchivedAt(LocalDateTime.now());
            application.setArchivedBy(staffUsername.trim());
        }
        return toDto(applicationRepository.save(application));
    }

    @Transactional
    public AdmissionApplicationDto restoreApplication(Long id) {
        AdmissionApplication application = applicationRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Application was not found."));
        application.setArchivedAt(null);
        application.setArchivedBy(null);
        return toDto(applicationRepository.save(application));
    }

    @Transactional
    public boolean verifyPendingApplicationPayment(Long id) {
        AdmissionApplication application = applicationRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Application was not found."));
        if (application.getArchivedAt() != null) {
            throw new IllegalArgumentException("Restore this application before checking its payment.");
        }
        if (!"PENDING_PAYMENT".equals(application.getStatus())) {
            throw new IllegalArgumentException("Only applications awaiting payment can be checked.");
        }
        if (application.getPaymentReference() == null || application.getPaymentReference().isBlank()) {
            throw new IllegalArgumentException("This application has no Paystack payment attempt to verify.");
        }
        return verifyApplicationPayment(application.getPaymentReference(), null);
    }

    @Transactional
    public AdmissionApplicationDto updateApplicationStatus(Long id, String requestedStatus) {
        String status = requestedStatus.trim().toUpperCase(Locale.ROOT);
        if (!List.of("REVIEWED", "DECLINED").contains(status)) {
            throw new IllegalArgumentException("Choose REVIEWED or DECLINED. Entrance exam results determine eligibility.");
        }
        AdmissionApplication application = applicationRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Application was not found."));
        ensureApplicationNotArchived(application);
        List<String> reviewableStatuses = List.of("SUBMITTED", "REVIEWED");
        List<String> declineableStatuses = List.of("SUBMITTED", "REVIEWED", "EXAM_PASSED", "EXAM_FAILED");
        if ("REVIEWED".equals(status) && !reviewableStatuses.contains(application.getStatus())) {
            throw new IllegalArgumentException("Only submitted applications can be marked reviewed.");
        }
        if ("DECLINED".equals(status) && !declineableStatuses.contains(application.getStatus())) {
            throw new IllegalArgumentException("This application cannot be declined in its current status.");
        }
        application.setStatus(status);
        return toDto(applicationRepository.save(application));
    }

    @Transactional
    public AdmissionApplicationDto recordEntranceExamScore(Long id, BigDecimal score) {
        if (score == null || score.compareTo(BigDecimal.ZERO) < 0 || score.compareTo(new BigDecimal("100")) > 0) {
            throw new IllegalArgumentException("Entrance exam score must be between 0 and 100.");
        }
        AdmissionApplication application = applicationRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Application was not found."));
        ensureApplicationNotArchived(application);
        if (!List.of("SUBMITTED", "REVIEWED").contains(application.getStatus())) {
            throw new IllegalArgumentException("Only submitted applications can receive an entrance exam score.");
        }

        BigDecimal normalizedScore;
        try {
            normalizedScore = score.setScale(2, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException exception) {
            throw new IllegalArgumentException("Entrance exam score must use no more than two decimal places.", exception);
        }
        application.setEntranceExamScore(normalizedScore);
        application.setStatus(normalizedScore.compareTo(ENTRANCE_EXAM_PASS_MARK) >= 0
                ? "EXAM_PASSED"
                : "EXAM_FAILED");
        return toDto(applicationRepository.save(application));
    }

    @Transactional
    public AdmissionApplicationDto confirmEnrollment(Long id) {
        AdmissionApplication application = applicationRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Application was not found."));
        ensureApplicationNotArchived(application);
        if ("ENROLLED".equals(application.getStatus())) {
            return toDto(application);
        }
        if (!"EXAM_PASSED".equals(application.getStatus())) {
            throw new IllegalArgumentException("Only applicants who passed the entrance exam can be enrolled.");
        }

        String[] nameParts = application.getStudentName().trim().split("\\s+", 2);
        Student student = new Student();
        student.setFirstName(nameParts[0]);
        student.setLastName(nameParts.length > 1 ? nameParts[1] : "");
        student.setDateOfBirth(application.getDateOfBirth());
        student.setGender(application.getGender());
        student.setStudentPhoto(application.getProfilePhoto());
        student.setParentName(application.getGuardianName());
        student.setParentEmail(application.getApplicant().getUsername());
        student.setParentContact(application.getGuardianPhone());

        SchoolClass schoolClass = classRepository.findByClassNameIgnoreCase(application.getClassApplyingFor())
                .orElse(null);
        student.setClassName(schoolClass == null ? application.getClassApplyingFor() : schoolClass.getClassName());
        student.setGradeLevel(schoolClass == null || schoolClass.getGradeName() == null
                ? student.getClassName()
                : schoolClass.getGradeName());

        Student enrolledStudent = studentService.saveStudent(student);
        application.setEnrolledStudent(enrolledStudent);
        application.setStatus("ENROLLED");
        application.setEnrolledAt(LocalDateTime.now());
        return toDto(applicationRepository.save(application));
    }

    @Transactional
    public AdmissionApplicationDto sendEnrollmentNotifications(Long id) {
        AdmissionApplication application = applicationRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new IllegalArgumentException("Application was not found."));
        if (!"ENROLLED".equals(application.getStatus()) || application.getEnrolledStudent() == null) {
            throw new IllegalArgumentException("Enrollment notifications can only be sent after enrollment.");
        }

        String studentName = application.getStudentName();
        String admissionNumber = application.getEnrolledStudent().getAdmissionNumber();
        if (!"SENT".equals(application.getEmailNotificationStatus())) {
            try {
                emailService.sendSimpleEmail(
                        application.getApplicant().getUsername(),
                        "Enrollment confirmed",
                        "<p>Dear " + escapeHtml(application.getGuardianName()) + ",</p>"
                                + "<p>Congratulations! " + escapeHtml(studentName)
                                + " has been enrolled in " + escapeHtml(application.getClassApplyingFor()) + ".</p>"
                                + "<p>Admission number: <strong>" + escapeHtml(admissionNumber) + "</strong></p>");
                application.setEmailNotificationStatus("SENT");
            } catch (IllegalStateException | MailException exception) {
                application.setEmailNotificationStatus("FAILED");
            }
        }
        if (!"SENT".equals(application.getSmsNotificationStatus())) {
            try {
                smsService.sendSms(
                        application.getGuardianPhone(),
                        "Congratulations! " + studentName + " has been enrolled in "
                                + application.getClassApplyingFor() + ". Admission number: " + admissionNumber + ".");
                application.setSmsNotificationStatus("SENT");
            } catch (IllegalArgumentException | IllegalStateException | RestClientException exception) {
                application.setSmsNotificationStatus("FAILED");
            }
        }
        return toDto(applicationRepository.save(application));
    }

    @Transactional(readOnly = true)
    public List<AdmissionEnquiryDto> getEnquiriesForStaff() {
        return enquiryRepository.findAllByOrderByCreatedAtDesc().stream().map(this::toDto).toList();
    }

    private void ensureApplicationOwner(AdmissionApplication application, String username) {
        if (!application.getApplicant().getUsername().equalsIgnoreCase(username)) {
            throw new IllegalArgumentException("This application does not belong to your account.");
        }
    }

    private void ensureApplicationNotArchived(AdmissionApplication application) {
        if (application.getArchivedAt() != null) {
            throw new IllegalArgumentException("Restore this application before updating its status.");
        }
    }

    private void markPaymentFailed(String reference, Long applicationId, String status) {
        AdmissionApplication application = applicationRepository.findByIdForUpdate(applicationId)
                .orElseThrow(() -> new IllegalArgumentException("Application was not found."));
        AdmissionPayment payment = paymentRepository.findByReferenceForUpdate(reference)
                .orElseThrow(() -> new IllegalArgumentException("Application payment reference was not found."));
        if (!"PENDING".equals(payment.getStatus())) {
            return;
        }
        payment.setStatus(status);
        if (reference.equals(application.getPaymentReference())) {
            application.setPaymentReference(null);
            application.setAuthorizationUrl(null);
            applicationRepository.save(application);
        }
        paymentRepository.save(payment);
    }

    private void requireConfigured() {
        if (secretKey.isBlank()) {
            throw new IllegalStateException("Paystack is not configured. Set PAYSTACK_SECRET_KEY on the backend.");
        }
    }

    private static String normalizeOptional(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private String validateClassApplyingFor(String className) {
        String requestedClass = className.trim();
        if (!classRepository.findAllByOrderByClassNameAsc().isEmpty()
                && classRepository.findByClassNameIgnoreCase(requestedClass).isEmpty()) {
            throw new IllegalArgumentException("Select a class currently offered by the school.");
        }
        return requestedClass;
    }

    private static String validateProfilePhoto(String profilePhoto) {
        if (profilePhoto == null || profilePhoto.isBlank()) {
            return null;
        }

        String photo = profilePhoto.trim();
        int comma = photo.indexOf(',');
        if (!photo.startsWith(PROFILE_PHOTO_PREFIX) || comma < 0
                || photo.length() > 2_800_000) {
            throw new IllegalArgumentException("Profile photo must be a JPEG or PNG image no larger than 2 MB.");
        }
        String metadata = photo.substring(0, comma);
        String encodedImage = photo.substring(comma + 1);
        if (!("data:image/jpeg;base64".equals(metadata) || "data:image/png;base64".equals(metadata))) {
            throw new IllegalArgumentException("Profile photo must be a JPEG or PNG image no larger than 2 MB.");
        }

        byte[] imageBytes;
        try {
            imageBytes = Base64.getDecoder().decode(encodedImage);
        } catch (IllegalArgumentException exception) {
            throw new IllegalArgumentException("Profile photo data is invalid.", exception);
        }
        if (imageBytes.length == 0 || imageBytes.length > MAX_PROFILE_PHOTO_BYTES) {
            throw new IllegalArgumentException("Profile photo must be no larger than 2 MB.");
        }

        boolean validJpeg = "data:image/jpeg;base64".equals(metadata)
                && imageBytes.length >= 3
                && (imageBytes[0] & 0xFF) == 0xFF
                && (imageBytes[1] & 0xFF) == 0xD8
                && (imageBytes[2] & 0xFF) == 0xFF;
        boolean validPng = "data:image/png;base64".equals(metadata)
                && imageBytes.length >= 8
                && (imageBytes[0] & 0xFF) == 0x89
                && imageBytes[1] == 0x50
                && imageBytes[2] == 0x4E
                && imageBytes[3] == 0x47
                && imageBytes[4] == 0x0D
                && imageBytes[5] == 0x0A
                && imageBytes[6] == 0x1A
                && imageBytes[7] == 0x0A;
        if (!validJpeg && !validPng) {
            throw new IllegalArgumentException("Profile photo content does not match its image format.");
        }
        return photo;
    }

    private AdmissionApplicationDto toDto(AdmissionApplication application) {
        return new AdmissionApplicationDto(
                application.getId(),
                application.getApplicationReference(),
                application.getApplicant().getUsername(),
                application.getStudentName(),
                application.getGender(),
                application.getProfilePhoto(),
                application.getDateOfBirth(),
                application.getClassApplyingFor(),
                application.getPreviousSchool(),
                application.getGuardianName(),
                application.getGuardianPhone(),
                application.getGuardianRelationship(),
                application.getNotes(),
                application.getApplicationFee(),
                application.getCurrency(),
                application.getPaymentReference(),
                application.getStatus(),
                application.getCreatedAt(),
                application.getPaidAt(),
                application.getEnrolledAt(),
                application.getEntranceExamScore(),
                application.getEnrolledStudent() == null
                        ? null
                        : application.getEnrolledStudent().getAdmissionNumber(),
                notificationStatus(application.getEmailNotificationStatus()),
                notificationStatus(application.getSmsNotificationStatus()),
                application.getArchivedAt(),
                application.getArchivedBy());
    }

    private AdmissionEnquiryDto toDto(AdmissionEnquiry enquiry) {
        return new AdmissionEnquiryDto(
                enquiry.getId(),
                enquiry.getName(),
                enquiry.getEmail(),
                enquiry.getPhone(),
                enquiry.getSubject(),
                enquiry.getMessage(),
                enquiry.getStatus(),
                enquiry.getCreatedAt());
    }

    private static String notificationStatus(String status) {
        return status == null ? "NOT_SENT" : status;
    }

    private static String escapeHtml(String value) {
        return value.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }
}
