package com.school.controllers;

import com.school.repositories.FeeRepository;
import com.school.repositories.AdmissionApplicationRepository;
import com.school.repositories.StudentRepository;
import com.school.repositories.TeacherRepository;
import com.school.repositories.UserRepository;
import com.school.repositories.NonTeachingStaffRepository;
import com.school.entities.Role;
import com.school.services.FeeAssessmentService;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.List;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DashboardControllerTest {

    @Test
    void dashboardUsesActiveLearnerFinanceTotals() {
        StudentRepository studentRepository = mock(StudentRepository.class);
        TeacherRepository teacherRepository = mock(TeacherRepository.class);
        FeeRepository feeRepository = mock(FeeRepository.class);
        FeeAssessmentService feeAssessmentService = mock(FeeAssessmentService.class);
        UserRepository userRepository = mock(UserRepository.class);
        NonTeachingStaffRepository nonTeachingStaffRepository = mock(NonTeachingStaffRepository.class);
        AdmissionApplicationRepository admissionApplicationRepository = mock(AdmissionApplicationRepository.class);

        when(studentRepository.countByEnabledTrue()).thenReturn(0L);
        when(teacherRepository.count()).thenReturn(3L);
        when(feeRepository.sumCollectedFeesForActiveStudents()).thenReturn(0.0);
        when(feeAssessmentService.getActiveLearnerOutstandingTotal()).thenReturn(0.0);
        when(userRepository.countByRoleAndEnabledTrue(Role.TEACHER)).thenReturn(3L);
        when(nonTeachingStaffRepository.countByActiveTrue()).thenReturn(2L);
        when(userRepository.countByRoleAndEnabledTrue(Role.DIRECTOR)).thenReturn(1L);
        when(userRepository.countByRoleAndEnabledTrue(Role.MANAGER)).thenReturn(2L);

        DashboardController controller = new DashboardController(
                studentRepository, teacherRepository, feeRepository, feeAssessmentService,
                userRepository, nonTeachingStaffRepository, admissionApplicationRepository);

        var authentication = new UsernamePasswordAuthenticationToken("admin", "",
                List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        Map<String, Object> stats = controller.getDashboardStats(authentication);

        assertEquals(0L, stats.get("totalStudents"));
        assertEquals(0.0, stats.get("totalCollected"));
        assertEquals(0.0, stats.get("totalDebt"));
        assertEquals(3L, stats.get("totalTeachingStaff"));
        assertEquals(2L, stats.get("totalNonTeachingStaff"));
        assertEquals(5L, stats.get("totalStaff"));
        assertEquals(1L, stats.get("totalDirectors"));
        assertEquals(2L, stats.get("totalManagers"));
        verify(feeRepository).sumCollectedFeesForActiveStudents();
        verify(feeRepository, never()).sumAllCollectedFees();
        verify(feeRepository, never()).findAllLatestPayments();
        verify(feeAssessmentService).getActiveLearnerOutstandingTotal();
    }

    @Test
    void teacherDashboardDoesNotReturnOrQueryFinancialData() {
        StudentRepository studentRepository = mock(StudentRepository.class);
        TeacherRepository teacherRepository = mock(TeacherRepository.class);
        FeeRepository feeRepository = mock(FeeRepository.class);
        FeeAssessmentService feeAssessmentService = mock(FeeAssessmentService.class);
        UserRepository userRepository = mock(UserRepository.class);
        NonTeachingStaffRepository nonTeachingStaffRepository = mock(NonTeachingStaffRepository.class);
        AdmissionApplicationRepository admissionApplicationRepository = mock(AdmissionApplicationRepository.class);
        DashboardController controller = new DashboardController(
                studentRepository, teacherRepository, feeRepository, feeAssessmentService,
                userRepository, nonTeachingStaffRepository, admissionApplicationRepository);
        var authentication = new UsernamePasswordAuthenticationToken("teacher", "",
                List.of(new SimpleGrantedAuthority("ROLE_TEACHER")));

        Map<String, Object> stats = controller.getDashboardStats(authentication);

        org.junit.jupiter.api.Assertions.assertFalse(stats.containsKey("totalCollected"));
        org.junit.jupiter.api.Assertions.assertFalse(stats.containsKey("totalDebt"));
        verify(feeRepository, never()).sumCollectedFeesForActiveStudents();
        verify(feeAssessmentService, never()).getActiveLearnerOutstandingTotal();
    }

    @Test
    void dashboardIncludesGenderBreakdownsAndEnrolledApplicants() {
        StudentRepository studentRepository = mock(StudentRepository.class);
        TeacherRepository teacherRepository = mock(TeacherRepository.class);
        FeeRepository feeRepository = mock(FeeRepository.class);
        FeeAssessmentService feeAssessmentService = mock(FeeAssessmentService.class);
        UserRepository userRepository = mock(UserRepository.class);
        NonTeachingStaffRepository nonTeachingStaffRepository = mock(NonTeachingStaffRepository.class);
        AdmissionApplicationRepository admissionApplicationRepository = mock(AdmissionApplicationRepository.class);

        when(studentRepository.countByEnabledTrue()).thenReturn(4L);
        when(studentRepository.countByEnabledTrueAndGenderIgnoreCase("MALE")).thenReturn(2L);
        when(studentRepository.countByEnabledTrueAndGenderIgnoreCase("FEMALE")).thenReturn(1L);
        when(userRepository.countByRoleAndEnabledTrue(Role.TEACHER)).thenReturn(2L);
        when(userRepository.countByRoleAndEnabledTrueAndGenderIgnoreCase(Role.TEACHER, "MALE")).thenReturn(1L);
        when(nonTeachingStaffRepository.countByActiveTrue()).thenReturn(1L);
        when(nonTeachingStaffRepository.countByActiveTrueAndGenderIgnoreCase("FEMALE")).thenReturn(1L);
        when(admissionApplicationRepository.countByArchivedAtIsNull()).thenReturn(3L);
        when(admissionApplicationRepository.countByArchivedAtIsNullAndStatus("ENROLLED")).thenReturn(1L);
        when(admissionApplicationRepository.countByArchivedAtIsNullAndGenderIgnoreCase("FEMALE")).thenReturn(2L);

        DashboardController controller = new DashboardController(
                studentRepository, teacherRepository, feeRepository, feeAssessmentService,
                userRepository, nonTeachingStaffRepository, admissionApplicationRepository);
        Map<String, Object> stats = controller.getDashboardStats(null);

        assertEquals(3L, stats.get("totalApplicants"));
        assertEquals(1L, stats.get("successfulApplicants"));
        assertEquals(2L, ((Map<?, ?>) stats.get("applicantGender")).get("female"));
        assertEquals(1L, ((Map<?, ?>) stats.get("applicantGender")).get("unspecified"));
        assertEquals(2L, ((Map<?, ?>) stats.get("studentGender")).get("male"));
        assertEquals(1L, ((Map<?, ?>) stats.get("studentGender")).get("unspecified"));
        assertEquals(1L, ((Map<?, ?>) stats.get("teachingStaffGender")).get("male"));
        assertEquals(1L, ((Map<?, ?>) stats.get("teachingStaffGender")).get("unspecified"));
        assertEquals(1L, ((Map<?, ?>) stats.get("nonTeachingStaffGender")).get("female"));
    }
}
