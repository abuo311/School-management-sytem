package com.school.controllers;

import com.school.dto.ApplicantRegistrationRequest;
import com.school.entities.Role;
import com.school.entities.User;
import com.school.repositories.UserRepository;
import com.school.services.AdmissionsService;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AdmissionsControllerTest {

    @Test
    void createsApplicantAccountWithEncodedPasswordAndRestrictedRole() {
        UserRepository userRepository = mock(UserRepository.class);
        PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
        AdmissionsController controller = new AdmissionsController(
                mock(AdmissionsService.class), userRepository, passwordEncoder);
        when(userRepository.existsByUsername("family@example.com")).thenReturn(false);
        when(passwordEncoder.encode("password123")).thenReturn("encoded-password");

        var response = controller.createApplicantAccount(
                new ApplicantRegistrationRequest("Family@Example.com", "Family Member", "password123"));

        assertEquals(HttpStatus.CREATED, response.getStatusCode());
        var applicantCaptor = org.mockito.ArgumentCaptor.forClass(User.class);
        verify(userRepository).saveAndFlush(applicantCaptor.capture());
        assertEquals("family@example.com", applicantCaptor.getValue().getUsername());
        assertEquals("encoded-password", applicantCaptor.getValue().getPassword());
        assertEquals(Role.APPLICANT, applicantCaptor.getValue().getRole());
    }

    @Test
    void rejectsEmailAlreadyUsedByAnotherAccount() {
        UserRepository userRepository = mock(UserRepository.class);
        AdmissionsController controller = new AdmissionsController(
                mock(AdmissionsService.class), userRepository, mock(PasswordEncoder.class));
        when(userRepository.existsByUsername("family@example.com")).thenReturn(true);

        var response = controller.createApplicantAccount(
                new ApplicantRegistrationRequest("family@example.com", "Family Member", "password123"));

        assertEquals(HttpStatus.CONFLICT, response.getStatusCode());
        verify(userRepository, never()).saveAndFlush(any());
    }

    @Test
    void mapsConcurrentDuplicateAccountCreationToConflict() {
        UserRepository userRepository = mock(UserRepository.class);
        AdmissionsController controller = new AdmissionsController(
                mock(AdmissionsService.class), userRepository, mock(PasswordEncoder.class));
        when(userRepository.existsByUsername("family@example.com")).thenReturn(false, true);
        doThrow(new DataIntegrityViolationException("duplicate username"))
                .when(userRepository).saveAndFlush(any(User.class));

        var response = controller.createApplicantAccount(
                new ApplicantRegistrationRequest("family@example.com", "Family Member", "password123"));

        assertEquals(HttpStatus.CONFLICT, response.getStatusCode());
    }
}
