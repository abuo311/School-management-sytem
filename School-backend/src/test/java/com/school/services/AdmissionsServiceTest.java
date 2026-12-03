package com.school.services;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.school.entities.AdmissionApplication;
import com.school.entities.AdmissionPayment;
import com.school.entities.Role;
import com.school.entities.User;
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
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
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
                new BigDecimal("200.00"),
                "GHS",
                "test-secret",
                "https://school.test/apply");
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
                new BigDecimal("200.001"),
                "GHS",
                "test-secret",
                "https://school.test/apply"));
    }

    private AdmissionApplication pendingApplication() {
        User applicant = new User();
        applicant.setUsername("parent@example.com");
        applicant.setRole(Role.APPLICANT);
        AdmissionApplication application = new AdmissionApplication();
        application.setId(7L);
        application.setApplicant(applicant);
        application.setApplicationReference("ADM-reference");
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
