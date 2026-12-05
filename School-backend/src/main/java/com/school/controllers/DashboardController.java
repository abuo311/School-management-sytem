package com.school.controllers;

import com.school.repositories.FeeRepository;
import com.school.repositories.StudentRepository;
import com.school.repositories.TeacherRepository;
import com.school.repositories.UserRepository;
import com.school.repositories.NonTeachingStaffRepository;
import com.school.repositories.AdmissionApplicationRepository;
import com.school.services.FeeAssessmentService;
import com.school.entities.Role;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/dashboard")
@CrossOrigin(origins = "https://school-management-sytem-seven.vercel.app/:5173")
public class DashboardController {

    private final StudentRepository studentRepository;
    private final TeacherRepository teacherRepository;
    private final FeeRepository feeRepository;
    private final FeeAssessmentService feeAssessmentService;
    private final UserRepository userRepository;
    private final NonTeachingStaffRepository nonTeachingStaffRepository;
    private final AdmissionApplicationRepository admissionApplicationRepository;

    public DashboardController(StudentRepository studentRepository,
            TeacherRepository teacherRepository,
            FeeRepository feeRepository,
            FeeAssessmentService feeAssessmentService,
            UserRepository userRepository,
            NonTeachingStaffRepository nonTeachingStaffRepository,
            AdmissionApplicationRepository admissionApplicationRepository) {
        this.studentRepository = studentRepository;
        this.teacherRepository = teacherRepository;
        this.feeRepository = feeRepository;
        this.feeAssessmentService = feeAssessmentService;
        this.userRepository = userRepository;
        this.nonTeachingStaffRepository = nonTeachingStaffRepository;
        this.admissionApplicationRepository = admissionApplicationRepository;
    }

    @GetMapping("/stats")
    public Map<String, Object> getDashboardStats(Authentication authentication) {
        Map<String, Object> stats = new HashMap<>();

        // 1. Basic Counts
        long totalStudents = studentRepository.countByEnabledTrue();
        stats.put("totalStudents", totalStudents);
        stats.put("totalTeachers", teacherRepository.count());

        long totalTeachingStaff = userRepository.countByRoleAndEnabledTrue(Role.TEACHER);
        long totalNonTeachingStaff = nonTeachingStaffRepository.countByActiveTrue();
        stats.put("totalTeachingStaff", totalTeachingStaff);
        stats.put("totalNonTeachingStaff", totalNonTeachingStaff);
        stats.put("totalStaff", totalTeachingStaff + totalNonTeachingStaff);
        stats.put("totalDirectors", userRepository.countByRoleAndEnabledTrue(Role.DIRECTOR));
        stats.put("totalManagers", userRepository.countByRoleAndEnabledTrue(Role.MANAGER));
        long totalApplicants = admissionApplicationRepository.countByArchivedAtIsNull();
        stats.put("totalApplicants", totalApplicants);
        stats.put("successfulApplicants", admissionApplicationRepository.countByArchivedAtIsNullAndStatus("ENROLLED"));
        stats.put("applicantGender", genderCounts(
                totalApplicants,
                admissionApplicationRepository.countByArchivedAtIsNullAndGenderIgnoreCase("MALE"),
                admissionApplicationRepository.countByArchivedAtIsNullAndGenderIgnoreCase("FEMALE"),
                admissionApplicationRepository.countByArchivedAtIsNullAndGenderIgnoreCase("OTHER"),
                admissionApplicationRepository.countByArchivedAtIsNullAndGenderIgnoreCase("PREFER_NOT_TO_SAY")));
        stats.put("studentGender", genderCounts(
                totalStudents,
                studentRepository.countByEnabledTrueAndGenderIgnoreCase("MALE"),
                studentRepository.countByEnabledTrueAndGenderIgnoreCase("FEMALE"),
                studentRepository.countByEnabledTrueAndGenderIgnoreCase("OTHER"),
                studentRepository.countByEnabledTrueAndGenderIgnoreCase("PREFER_NOT_TO_SAY")));
        stats.put("teachingStaffGender", genderCounts(
                totalTeachingStaff,
                userRepository.countByRoleAndEnabledTrueAndGenderIgnoreCase(Role.TEACHER, "MALE"),
                userRepository.countByRoleAndEnabledTrueAndGenderIgnoreCase(Role.TEACHER, "FEMALE"),
                userRepository.countByRoleAndEnabledTrueAndGenderIgnoreCase(Role.TEACHER, "OTHER"),
                userRepository.countByRoleAndEnabledTrueAndGenderIgnoreCase(Role.TEACHER, "PREFER_NOT_TO_SAY")));
        stats.put("nonTeachingStaffGender", genderCounts(
                totalNonTeachingStaff,
                nonTeachingStaffRepository.countByActiveTrueAndGenderIgnoreCase("MALE"),
                nonTeachingStaffRepository.countByActiveTrueAndGenderIgnoreCase("FEMALE"),
                nonTeachingStaffRepository.countByActiveTrueAndGenderIgnoreCase("OTHER"),
                nonTeachingStaffRepository.countByActiveTrueAndGenderIgnoreCase("PREFER_NOT_TO_SAY")));

        boolean canViewFinance = authentication != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> authority.getAuthority().equals("ROLE_SUPER_ADMIN")
                        || authority.getAuthority().equals("ROLE_ADMIN")
                        || authority.getAuthority().equals("ROLE_DIRECTOR")
                        || authority.getAuthority().equals("ROLE_MANAGER")
                        || authority.getAuthority().equals("ROLE_BURSAR"));
        if (canViewFinance) {
            stats.put("totalCollected", feeRepository.sumCollectedFeesForActiveStudents());
            stats.put("totalDebt", feeAssessmentService.getActiveLearnerOutstandingTotal());
        }

        return stats;
    }

    private Map<String, Long> genderCounts(long total, long male, long female, long other, long preferNotToSay) {
        Map<String, Long> counts = new HashMap<>();
        counts.put("total", total);
        counts.put("male", male);
        counts.put("female", female);
        counts.put("other", other);
        counts.put("preferNotToSay", preferNotToSay);
        counts.put("unspecified", Math.max(0, total - male - female - other - preferNotToSay));
        return counts;
    }
}