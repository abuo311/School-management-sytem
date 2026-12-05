package com.school.controllers;

import com.school.entities.User;
import com.school.entities.Role;
import com.school.entities.Teacher;
import com.school.dto.PasswordChangeRequest;
import com.school.repositories.TeacherRepository;
import com.school.repositories.UserRepository;
import com.school.util.GenderValues;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/users")
@CrossOrigin(origins = "https://school-management-sytem-seven.vercel.app/:5173", allowCredentials = "true")
public class UserController {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private TeacherRepository teacherRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private boolean canManageUsers(UserDetails currentUser) {
        if (currentUser == null) {
            return false;
        }
        return userRepository.findByUsername(currentUser.getUsername())
                .map(user -> user.getRole() == Role.SUPER_ADMIN
                        || user.getRole() == Role.ADMIN
                        || user.getRole() == Role.DIRECTOR)
                .orElse(false);
    }

    @GetMapping
    public ResponseEntity<List<User>> getAllUsers() {
        return ResponseEntity.ok(userRepository.findAll().stream()
                .filter(user -> user.getRole() != Role.APPLICANT)
                .toList());
    }

    @GetMapping("/unassigned")
    public ResponseEntity<?> getUnassignedUsers() {
        try {
            List<User> users = userRepository.findUnassignedUsers().stream()
                    .filter(user -> user.getRole() == Role.TEACHER && user.isEnabled())
                    .toList();
            return ResponseEntity.ok(users);
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body("Error fetching unassigned users: " + e.getMessage());
        }
    }

    @PostMapping
    public ResponseEntity<?> createUser(
            @RequestBody User user,
            @AuthenticationPrincipal UserDetails currentUser) {
        if (!canManageUsers(currentUser)) {
            return ResponseEntity.status(403).body("Only an administrator or director can create user accounts.");
        }
        if (user.getRole() == null) {
            return ResponseEntity.badRequest().body("A system role is required.");
        }
        if (user.getRole() == Role.STUDENT || user.getRole() == Role.APPLICANT) {
            return ResponseEntity.badRequest()
                    .body("Student and applicant accounts must be created from their respective portals.");
        }
        String gender = GenderValues.normalize(user.getGender());
        if (gender == null) {
            return ResponseEntity.badRequest().body("A valid gender is required for staff accounts.");
        }
        if (userRepository.findByUsername(user.getUsername()).isPresent()) {
            return ResponseEntity.badRequest().body("Username already exists!");
        }
        user.setGender(gender);
        user.setPassword(passwordEncoder.encode(user.getPassword()));
        user.setStatus("ACTIVE");
        user.setEnabled(true);
        userRepository.save(user);
        return ResponseEntity.ok("User created successfully!");
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> updateUser(
            @PathVariable Long id,
            @RequestBody User userDetails,
            @AuthenticationPrincipal UserDetails currentUser) {
        if (!canManageUsers(currentUser)) {
            return ResponseEntity.status(403).body("Only an administrator or director can update user accounts.");
        }
        return userRepository.findById(id).map(user -> {
            if ((user.getRole() == Role.ADMIN || user.getRole() == Role.SUPER_ADMIN)
                    && "INACTIVE".equalsIgnoreCase(userDetails.getStatus())) {
                return ResponseEntity.badRequest()
                        .body("Security Protection: Administrator accounts cannot be disabled.");
            }
            if (userDetails.getFullName() != null) {
                if (userDetails.getFullName().isBlank()) {
                    return ResponseEntity.badRequest().body("Full name cannot be blank.");
                }
                user.setFullName(userDetails.getFullName().trim());
            }
            if (userDetails.getGender() != null) {
                String gender = GenderValues.normalize(userDetails.getGender());
                if (gender == null) {
                    return ResponseEntity.badRequest().body("Choose a valid gender.");
                }
                user.setGender(gender);
            }
            if (userDetails.getRole() != null) {
                if (user.getRole() == Role.APPLICANT && userDetails.getRole() != Role.APPLICANT) {
                    return ResponseEntity.badRequest()
                            .body("Applicant accounts cannot be changed into school staff accounts.");
                }
                if (userDetails.getRole() == Role.STUDENT || userDetails.getRole() == Role.APPLICANT) {
                    return ResponseEntity.badRequest()
                            .body("Student and applicant accounts cannot be reassigned to a system role.");
                }
                if ((user.getRole() == Role.SUPER_ADMIN || user.getRole() == Role.ADMIN)
                        && userDetails.getRole() != Role.SUPER_ADMIN
                        && userDetails.getRole() != Role.ADMIN) {
                    return ResponseEntity.badRequest()
                            .body("Administrator accounts cannot be changed to a lower role.");
                }
                if (user.getRole() == Role.STUDENT && userDetails.getRole() != Role.STUDENT) {
                    return ResponseEntity.badRequest()
                            .body("Student learning accounts must remain linked to their student record.");
                }
                if (currentUser != null && currentUser.getUsername().equals(user.getUsername())
                        && userDetails.getRole() != user.getRole()) {
                    return ResponseEntity.badRequest()
                            .body("You cannot change your own account role.");
                }
                user.setRole(userDetails.getRole());
            }
            if (userDetails.getStatus() != null) {
                user.setStatus(userDetails.getStatus());
                user.setEnabled("ACTIVE".equalsIgnoreCase(userDetails.getStatus()));
            }
            if (userDetails.getProfilePhoto() != null) {
                user.setProfilePhoto(userDetails.getProfilePhoto());
            }
            userRepository.save(user);
            return ResponseEntity.ok(user);
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/reset-password/{id}")
    public ResponseEntity<?> resetPassword(
            @PathVariable Long id,
            @RequestBody Map<String, String> payload,
            @AuthenticationPrincipal UserDetails currentUser) {
        if (!canManageUsers(currentUser)) {
            return ResponseEntity.status(403).body("Only an administrator or director can reset passwords.");
        }
        String newPassword = payload.get("password");
        return userRepository.findById(id).map(user -> {
            user.setPassword(passwordEncoder.encode(newPassword));
            userRepository.save(user);
            return ResponseEntity.ok("Password updated successfully!");
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/change-password")
    public ResponseEntity<?> changeOwnPassword(
            @Valid @RequestBody PasswordChangeRequest request,
            @AuthenticationPrincipal UserDetails currentUser) {
        if (currentUser == null) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "Sign in before changing your password."));
        }
        if (request.newPassword().getBytes(StandardCharsets.UTF_8).length > 72) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "New passwords must be no more than 72 UTF-8 bytes."));
        }

        var userResult = userRepository.findByUsername(currentUser.getUsername());
        if (userResult.isEmpty()) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "The signed-in account could not be found."));
        }

        User user = userResult.get();
        if (!passwordEncoder.matches(request.currentPassword(), user.getPassword())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("message", "The current password is incorrect."));
        }

        user.setPassword(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        return ResponseEntity.ok(Map.of("message", "Password changed successfully."));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteUser(
            @PathVariable Long id,
            @AuthenticationPrincipal UserDetails currentUser) {
        if (!canManageUsers(currentUser)) {
            return ResponseEntity.status(403).body("Only an administrator or director can delete user accounts.");
        }
        return userRepository.findById(id).map(user -> {
            if (user.getRole() == Role.ADMIN || user.getRole() == Role.SUPER_ADMIN) {
                return ResponseEntity.badRequest()
                        .body("Security Protection: Administrator accounts cannot be deleted.");
            }
            if (user.getRole() == Role.APPLICANT) {
                return ResponseEntity.badRequest()
                        .body("Applicant accounts must be managed through the admissions portal.");
            }
            try {
                List<Teacher> teacherProfiles = teacherRepository.findByUser_IdIn(List.of(user.getId()));
                teacherProfiles.forEach(teacher -> teacher.setUser(null));
                if (!teacherProfiles.isEmpty()) {
                    teacherRepository.saveAllAndFlush(teacherProfiles);
                }
                user.setTeacher(null);
                userRepository.delete(user);
                userRepository.flush();
                return ResponseEntity.ok("User deleted successfully!");
            } catch (DataIntegrityViolationException exception) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body("This user account is linked to existing school records. Reassign or remove those records before deleting the account.");
            }
        }).orElse(ResponseEntity.notFound().build());
    }
}