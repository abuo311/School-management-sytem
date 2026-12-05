package com.school.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.school.entities.AdmissionApplication;
import com.school.entities.AdmissionPayment;
import com.school.entities.Role;
import com.school.entities.SchoolSettings;
import com.school.entities.SchoolActivityData;
import com.school.entities.Student;
import com.school.entities.User;
import com.school.dto.AdmissionApplicationRequest;
import com.school.repositories.AdmissionApplicationRepository;
import com.school.repositories.AdmissionEnquiryRepository;
import com.school.repositories.AdmissionPaymentRepository;
import com.school.repositories.ClassRepository;
import com.school.repositories.SettingsRepository;
import com.school.repositories.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;
import static org.springframework.http.HttpMethod.GET;
import static org.springframework.http.HttpMethod.POST;

class AdmissionsServiceTest {
    private final AdmissionApplicationRepository applicationRepository = mock(AdmissionApplicationRepository.class);
    private final AdmissionEnquiryRepository enquiryRepository = mock(AdmissionEnquiryRepository.class);
    private final AdmissionPaymentRepository paymentRepository = mock(AdmissionPaymentRepository.class);
    private final ClassRepository classRepository = mock(ClassRepository.class);
    private final SettingsRepository settingsRepository = mock(SettingsRepository.class);
    private final UserRepository userRepository = mock(UserRepository.class);
    private final StudentService studentService = mock(StudentService.class);
    private final EmailService emailService = mock(EmailService.class);
    private final SmsService smsService = mock(SmsService.class);
    private MockRestServiceServer paystack;
    private AdmissionsService service;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        paystack = MockRestServiceServer.bindTo(builder).build();
        service = new AdmissionsService(
                builder,
                new ObjectMapper(),
                applicationRepository,
                enquiryRepository,
                paymentRepository,
                classRepository,
                settingsRepository,
                userRepository,
                studentService,
                emailService,
                smsService,
                new BigDecimal("200.00"),
                "GHS",
                "test-secret",
                "https://school.test/apply");
    }

    @Test
    @SuppressWarnings("null")
    void usesConfiguredApplicationFeeForNewApplicationsAndPublicInformation() {
        User applicant = new User();
        applicant.setUsername("parent@example.com");
        applicant.setRole(Role.APPLICANT);
        when(userRepository.findByUsername("parent@example.com")).thenReturn(Optional.of(applicant));
        when(classRepository.findAllByOrderByClassNameAsc()).thenReturn(List.of());
        SchoolSettings settings = new SchoolSettings();
        settings.setApplicationFee(new BigDecimal("375.50"));
        when(settingsRepository.findFirstByOrderByIdAsc()).thenReturn(Optional.of(settings));
        when(applicationRepository.save(org.mockito.ArgumentMatchers.any(AdmissionApplication.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        var application = service.createApplication("parent@example.com", new AdmissionApplicationRequest(
                "Learner Name",
                "MALE",
                null,
                LocalDate.of(2018, 1, 15),
                "GRADE 1",
                null,
                "Parent Name",
                "0240000000",
                "Parent",
                null));

        assertEquals(new BigDecimal("375.50"), application.applicationFee());
        assertEquals(new BigDecimal("375.50"), service.getPublicSchoolInfo().applicationFee());
    }

    @Test
    void includesConfiguredActivitiesInPublicSchoolInformation() {
        SchoolActivityData activity = new SchoolActivityData();
        activity.setTitle("Cultural Day");
        activity.setDescription("Celebrating our school community.");
        activity.setImageUrl("data:image/jpeg;base64,/9j/2Q==");
        SchoolSettings settings = new SchoolSettings();
        settings.setActivities(List.of(activity));
        when(settingsRepository.findFirstByOrderByIdAsc()).thenReturn(Optional.of(settings));
        when(classRepository.findAllByOrderByClassNameAsc()).thenReturn(List.of());

        var publicInfo = service.getPublicSchoolInfo();

        assertEquals(1, publicInfo.activities().size());
        assertEquals("Cultural Day", publicInfo.activities().get(0).title());
        assertEquals("Celebrating our school community.", publicInfo.activities().get(0).description());
        assertEquals("data:image/jpeg;base64,/9j/2Q==", publicInfo.activities().get(0).imageUrl());
    }

    @Test
    void submitsApplicationOnlyWhenPaystackConfirmsTheExactFee() {
        AdmissionApplication application = pendingApplication();
        AdmissionPayment payment = pendingPayment(application);
        when(paymentRepository.findByReference("ADM-PAY-test")).thenReturn(Optional.of(payment));
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));
        when(paymentRepository.findByReferenceForUpdate("ADM-PAY-test")).thenReturn(Optional.of(payment));
        paystack.expect(requestTo("https://api.paystack.co/transaction/verify/ADM-PAY-test"))
                .andExpect(method(GET))
                .andExpect(header("Authorization", "Bearer test-secret"))
                .andRespond(withSuccess("""
                        {"status":true,"data":{"status":"success","reference":"ADM-PAY-test","currency":"GHS","amount":20000}}
                        """, MediaType.APPLICATION_JSON));

        assertTrue(service.verifyApplicationPayment("ADM-PAY-test", "parent@example.com"));
        assertEquals("SUBMITTED", application.getStatus());
        assertEquals("SUCCESS", payment.getStatus());
        assertTrue(application.getPaidAt() != null);
        verify(applicationRepository).save(application);
        verify(paymentRepository).save(payment);
        paystack.verify();
    }

    @Test
    void verifiesApplicationPaymentsReceivedThroughThePaystackWebhook() throws Exception {
        AdmissionApplication application = pendingApplication();
        AdmissionPayment payment = pendingPayment(application);
        when(paymentRepository.findByReference("ADM-PAY-test")).thenReturn(Optional.of(payment));
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));
        when(paymentRepository.findByReferenceForUpdate("ADM-PAY-test")).thenReturn(Optional.of(payment));
        paystack.expect(requestTo("https://api.paystack.co/transaction/verify/ADM-PAY-test"))
                .andExpect(method(GET))
                .andRespond(withSuccess("""
                        {"status":true,"data":{"status":"success","reference":"ADM-PAY-test","currency":"GHS","amount":20000}}
                        """, MediaType.APPLICATION_JSON));

        assertTrue(service.handleApplicationPaymentWebhook(
                "{\"event\":\"charge.success\",\"data\":{\"reference\":\"ADM-PAY-test\"}}"));

        assertEquals("SUBMITTED", application.getStatus());
        assertEquals("SUCCESS", payment.getStatus());
        paystack.verify();
    }

    @Test
    void doesNotSubmitApplicationWhenTheProviderAmountDoesNotMatch() {
        AdmissionApplication application = pendingApplication();
        AdmissionPayment payment = pendingPayment(application);
        when(paymentRepository.findByReference("ADM-PAY-test")).thenReturn(Optional.of(payment));
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));
        when(paymentRepository.findByReferenceForUpdate("ADM-PAY-test")).thenReturn(Optional.of(payment));
        paystack.expect(requestTo("https://api.paystack.co/transaction/verify/ADM-PAY-test"))
                .andExpect(method(GET))
                .andRespond(withSuccess("""
                        {"status":true,"data":{"status":"success","reference":"ADM-PAY-test","currency":"GHS","amount":10000}}
                        """, MediaType.APPLICATION_JSON));

        assertFalse(service.verifyApplicationPayment("ADM-PAY-test", "parent@example.com"));
        assertEquals("PENDING_PAYMENT", application.getStatus());
        assertEquals("INVALID", payment.getStatus());
        assertNull(application.getPaymentReference());
        paystack.verify();
    }

    @Test
    void startsANewCheckoutAfterPaystackMarksThePreviousAttemptFailed() {
        AdmissionApplication application = pendingApplication();
        AdmissionPayment oldPayment = pendingPayment(application);
        when(paymentRepository.findByReference("ADM-PAY-test")).thenReturn(Optional.of(oldPayment));
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));
        when(paymentRepository.findByReferenceForUpdate("ADM-PAY-test")).thenReturn(Optional.of(oldPayment));
        paystack.expect(requestTo("https://api.paystack.co/transaction/verify/ADM-PAY-test"))
                .andExpect(method(GET))
                .andRespond(withSuccess("""
                        {"status":true,"data":{"status":"failed","reference":"ADM-PAY-test","currency":"GHS","amount":20000}}
                        """, MediaType.APPLICATION_JSON));
        paystack.expect(requestTo("https://api.paystack.co/transaction/initialize"))
                .andExpect(method(POST))
                .andRespond(withSuccess("""
                        {"status":true,"data":{"authorization_url":"https://paystack.test/checkout"}}
                        """, MediaType.APPLICATION_JSON));

        assertFalse(service.verifyApplicationPayment("ADM-PAY-test", "parent@example.com"));
        assertEquals("FAILED", oldPayment.getStatus());
        assertNull(application.getPaymentReference());

        var checkout = service.initializeApplicationPayment(7L, "parent@example.com");

        assertEquals("https://paystack.test/checkout", checkout.authorizationUrl());
        assertNotEquals("ADM-PAY-test", checkout.reference());
        assertEquals(checkout.reference(), application.getPaymentReference());
        paystack.verify();
    }

    @Test
    void recordsLateConcurrentChargeAsDuplicateWithoutUndoingApplicationSubmission() {
        AdmissionApplication application = pendingApplication();
        AdmissionPayment payment = pendingPayment(application);
        AdmissionApplication alreadySubmitted = pendingApplication();
        alreadySubmitted.setStatus("SUBMITTED");
        when(paymentRepository.findByReference("ADM-PAY-test")).thenReturn(Optional.of(payment));
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(alreadySubmitted));
        when(paymentRepository.findByReferenceForUpdate("ADM-PAY-test")).thenReturn(Optional.of(payment));
        paystack.expect(requestTo("https://api.paystack.co/transaction/verify/ADM-PAY-test"))
                .andExpect(method(GET))
                .andRespond(withSuccess("""
                        {"status":true,"data":{"status":"success","reference":"ADM-PAY-test","currency":"GHS","amount":20000}}
                        """, MediaType.APPLICATION_JSON));

        assertTrue(service.verifyApplicationPayment("ADM-PAY-test", "parent@example.com"));

        assertEquals("DUPLICATE_SUCCESS", payment.getStatus());
        assertTrue(payment.getPaidAt() != null);
        assertEquals("SUBMITTED", alreadySubmitted.getStatus());
        paystack.verify();
    }

    @Test
    void rejectsApplicationFeesThatPaystackCannotRepresentAccurately() {
        assertThrows(IllegalArgumentException.class, () -> new AdmissionsService(
                RestClient.builder(),
                new ObjectMapper(),
                applicationRepository,
                enquiryRepository,
                paymentRepository,
                classRepository,
                settingsRepository,
                userRepository,
                studentService,
                emailService,
                smsService,
                new BigDecimal("200.001"),
                "GHS",
                "test-secret",
                "https://school.test/apply"));
    }

    @Test
    void recordsEntranceExamScoreAndPassesAtFiftyPercent() {
        AdmissionApplication application = pendingApplication();
        application.setStatus("REVIEWED");
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));
        when(applicationRepository.save(application)).thenReturn(application);

        var result = service.recordEntranceExamScore(7L, new BigDecimal("50"));

        assertEquals("EXAM_PASSED", result.status());
        assertEquals(new BigDecimal("50.00"), result.entranceExamScore());
    }

    @Test
    void marksScoresBelowFiftyPercentAsFailed() {
        AdmissionApplication application = pendingApplication();
        application.setStatus("REVIEWED");
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));
        when(applicationRepository.save(application)).thenReturn(application);

        var result = service.recordEntranceExamScore(7L, new BigDecimal("49.99"));

        assertEquals("EXAM_FAILED", result.status());
        assertEquals(new BigDecimal("49.99"), result.entranceExamScore());
    }

    @Test
    void rejectsScoresOutsideThePercentageRange() {
        assertThrows(IllegalArgumentException.class,
                () -> service.recordEntranceExamScore(7L, new BigDecimal("100.01")));
    }

    @Test
    void enrollmentRequiresExamPassAndCreatesAStudentRecord() {
        AdmissionApplication application = pendingApplication();
        application.setStatus("EXAM_PASSED");
        application.setProfilePhoto("data:image/jpeg;base64,/9j/AA==");
        Student enrolledStudent = new Student();
        enrolledStudent.setAdmissionNumber("PPS-0001");
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));
        when(applicationRepository.save(application)).thenReturn(application);
        when(studentService.saveStudent(org.mockito.ArgumentMatchers.any(Student.class))).thenReturn(enrolledStudent);

        var result = service.confirmEnrollment(7L);

        assertEquals("ENROLLED", result.status());
        assertEquals("PPS-0001", result.studentAdmissionNumber());
        assertEquals("data:image/jpeg;base64,/9j/AA==", result.profilePhoto());
        assertTrue(application.getEnrolledAt() != null);
        assertEquals(enrolledStudent, application.getEnrolledStudent());
        verify(studentService).saveStudent(org.mockito.ArgumentMatchers.argThat(student ->
                "Learner".equals(student.getFirstName())
                        && "Name".equals(student.getLastName())
                        && "FEMALE".equals(student.getGender())
                        && "data:image/jpeg;base64,/9j/AA==".equals(student.getStudentPhoto())
                        && "parent@example.com".equals(student.getParentEmail())
                        && "0240000000".equals(student.getParentContact())));
    }

    @Test
    void rejectsProfilePhotoWhoseDataDoesNotMatchItsDeclaredImageType() {
        User applicant = new User();
        applicant.setUsername("parent@example.com");
        applicant.setRole(Role.APPLICANT);
        when(userRepository.findByUsername("parent@example.com")).thenReturn(Optional.of(applicant));
        when(classRepository.findAllByOrderByClassNameAsc()).thenReturn(List.of());

        AdmissionApplicationRequest request = new AdmissionApplicationRequest(
                "Learner Name",
                "MALE",
                "data:image/png;base64,/9j/AA==",
                LocalDate.of(2018, 1, 15),
                "GRADE 1",
                null,
                "Parent Name",
                "0240000000",
                "Parent",
                null);

        assertThrows(IllegalArgumentException.class,
                () -> service.createApplication("parent@example.com", request));
    }

    @Test
    void updatesApplicationDetailsWithoutChangingPaymentOrWorkflowState() {
        AdmissionApplication application = pendingApplication();
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));
        when(classRepository.findAllByOrderByClassNameAsc()).thenReturn(List.of());
        when(applicationRepository.save(application)).thenReturn(application);

        var result = service.updateApplicationDetails(7L, new AdmissionApplicationRequest(
                "Updated Learner",
                "FEMALE",
                null,
                LocalDate.of(2017, 4, 12),
                "GRADE 2",
                "Previous School",
                "Updated Guardian",
                "0241111111",
                "Parent",
                "Updated notes"));

        assertEquals("Updated Learner", result.studentName());
        assertEquals("FEMALE", result.gender());
        assertEquals("GRADE 2", result.classApplyingFor());
        assertEquals("PENDING_PAYMENT", result.status());
        assertEquals("ADM-PAY-test", result.paymentReference());
        assertEquals(LocalDate.of(2017, 4, 12), result.dateOfBirth());
    }

    @Test
    void doesNotAllowChangingClassAfterAnEntranceExamHasBeenRecorded() {
        AdmissionApplication application = pendingApplication();
        application.setStatus("EXAM_PASSED");
        application.setEntranceExamScore(new BigDecimal("75.00"));
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));

        assertThrows(IllegalArgumentException.class, () -> service.updateApplicationDetails(
                7L,
                new AdmissionApplicationRequest(
                        "Learner Name",
                        "MALE",
                        null,
                        LocalDate.of(2018, 1, 15),
                        "GRADE 2",
                        null,
                        "Parent Name",
                        "0240000000",
                        "Parent",
                        null)));
    }

    @Test
    void archivesAndRestoresApplicationWhileApplicantListingExcludesArchivedRecords() {
        AdmissionApplication application = pendingApplication();
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));
        when(applicationRepository.save(application)).thenReturn(application);
        when(applicationRepository.findAllByApplicant_UsernameAndArchivedAtIsNullOrderByCreatedAtDesc(
                "parent@example.com"))
                .thenReturn(List.of());
        when(applicationRepository.findAllByArchivedAtIsNullOrderByCreatedAtDesc()).thenReturn(List.of());
        when(applicationRepository.findAllByArchivedAtIsNotNullOrderByCreatedAtDesc())
                .thenReturn(List.of(application));

        var archived = service.archiveApplication(7L, "staff@example.com");

        assertEquals("staff@example.com", archived.archivedBy());
        assertTrue(archived.archivedAt() != null);
        assertTrue(service.getApplicantApplications("parent@example.com").isEmpty());
        assertTrue(service.getApplicationsForStaff(false).isEmpty());
        assertEquals(1, service.getApplicationsForStaff(true).size());

        var restored = service.restoreApplication(7L);

        assertNull(restored.archivedAt());
        assertNull(restored.archivedBy());
        verify(applicationRepository, org.mockito.Mockito.times(2)).save(application);
    }

    @Test
    void doesNotAllowArchivingAnEnrolledApplication() {
        AdmissionApplication application = pendingApplication();
        application.setStatus("ENROLLED");
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));

        assertThrows(IllegalArgumentException.class,
                () -> service.archiveApplication(7L, "staff@example.com"));

        org.mockito.Mockito.verify(applicationRepository, org.mockito.Mockito.never())
                .save(org.mockito.ArgumentMatchers.any(AdmissionApplication.class));
    }

    @Test
    void archivedApplicationsCannotBeReviewed() {
        AdmissionApplication application = pendingApplication();
        application.setArchivedAt(java.time.LocalDateTime.now());
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));

        assertThrows(IllegalArgumentException.class,
                () -> service.updateApplicationStatus(7L, "REVIEWED"));
    }

    @Test
    void staffPaymentCheckUsesPaystackAndOnlySubmitsOnProviderConfirmation() {
        AdmissionApplication application = pendingApplication();
        AdmissionPayment payment = pendingPayment(application);
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));
        when(paymentRepository.findByReference("ADM-PAY-test")).thenReturn(Optional.of(payment));
        when(paymentRepository.findByReferenceForUpdate("ADM-PAY-test")).thenReturn(Optional.of(payment));
        paystack.expect(requestTo("https://api.paystack.co/transaction/verify/ADM-PAY-test"))
                .andExpect(method(GET))
                .andRespond(withSuccess("""
                        {"status":true,"data":{"status":"success","reference":"ADM-PAY-test","currency":"GHS","amount":20000}}
                        """, MediaType.APPLICATION_JSON));

        assertTrue(service.verifyPendingApplicationPayment(7L));
        assertEquals("SUBMITTED", application.getStatus());
        paystack.verify();
    }

    @Test
    void doesNotEnrollAnApplicantWhoDidNotPassTheEntranceExam() {
        AdmissionApplication application = pendingApplication();
        application.setStatus("EXAM_FAILED");
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));

        assertThrows(IllegalArgumentException.class, () -> service.confirmEnrollment(7L));

        org.mockito.Mockito.verifyNoInteractions(studentService);
    }

    @Test
    void sendsEnrollmentNotificationsToEmailAndSmsAndRetainsFailureForRetry() {
        AdmissionApplication application = pendingApplication();
        application.setStatus("ENROLLED");
        Student enrolledStudent = new Student();
        enrolledStudent.setAdmissionNumber("PPS-0001");
        application.setEnrolledStudent(enrolledStudent);
        when(applicationRepository.findByIdForUpdate(7L)).thenReturn(Optional.of(application));
        when(applicationRepository.save(application)).thenReturn(application);
        org.mockito.Mockito.doThrow(new IllegalStateException("SMS not configured"))
                .when(smsService).sendSms(org.mockito.ArgumentMatchers.anyString(), org.mockito.ArgumentMatchers.anyString());

        var result = service.sendEnrollmentNotifications(7L);

        assertEquals("SENT", result.emailNotificationStatus());
        assertEquals("FAILED", result.smsNotificationStatus());
        verify(emailService).sendSimpleEmail(
                org.mockito.ArgumentMatchers.eq("parent@example.com"),
                org.mockito.ArgumentMatchers.eq("Enrollment confirmed"),
                org.mockito.ArgumentMatchers.contains("PPS-0001"));

        var retried = service.sendEnrollmentNotifications(7L);

        assertEquals("SENT", retried.emailNotificationStatus());
        assertEquals("FAILED", retried.smsNotificationStatus());
        verify(emailService, times(1)).sendSimpleEmail(
                org.mockito.ArgumentMatchers.eq("parent@example.com"),
                org.mockito.ArgumentMatchers.eq("Enrollment confirmed"),
                org.mockito.ArgumentMatchers.contains("PPS-0001"));
        verify(smsService, times(2)).sendSms(
                org.mockito.ArgumentMatchers.anyString(),
                org.mockito.ArgumentMatchers.anyString());
    }

    private AdmissionApplication pendingApplication() {
        User applicant = new User();
        applicant.setUsername("parent@example.com");
        applicant.setRole(Role.APPLICANT);
        AdmissionApplication application = new AdmissionApplication();
        application.setId(7L);
        application.setApplicant(applicant);
        application.setApplicationReference("ADM-reference");
        application.setStudentName("Learner Name");
        application.setGender("FEMALE");
        application.setDateOfBirth(LocalDate.of(2018, 1, 15));
        application.setClassApplyingFor("GRADE 1");
        application.setGuardianName("Parent Name");
        application.setGuardianPhone("0240000000");
        application.setGuardianRelationship("Parent");
        application.setApplicationFee(new BigDecimal("200.00"));
        application.setCurrency("GHS");
        application.setPaymentReference("ADM-PAY-test");
        application.setAuthorizationUrl("https://paystack.test/checkout");
        application.setStatus("PENDING_PAYMENT");
        return application;
    }

    private AdmissionPayment pendingPayment(AdmissionApplication application) {
        AdmissionPayment payment = new AdmissionPayment();
        payment.setApplication(application);
        payment.setReference("ADM-PAY-test");
        payment.setAmount(new BigDecimal("200.00"));
        payment.setCurrency("GHS");
        payment.setAuthorizationUrl("https://paystack.test/checkout");
        payment.setStatus("PENDING");
        return payment;
    }
}
