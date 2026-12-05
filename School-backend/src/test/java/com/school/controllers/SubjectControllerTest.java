package com.school.controllers;

import com.school.entities.Role;
import com.school.entities.Subject;
import com.school.entities.User;
import com.school.repositories.SubjectRepository;
import com.school.repositories.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SubjectControllerTest {

    @Test
    void rejectsNonTeacherAssignmentWhenCreatingSubject() {
        SubjectRepository subjectRepository = mock(SubjectRepository.class);
        UserRepository userRepository = mock(UserRepository.class);
        SubjectController controller = new SubjectController(subjectRepository, userRepository);
        User staff = new User();
        staff.setRole(Role.ADMIN);
        when(userRepository.findById(12L)).thenReturn(Optional.of(staff));

        var response = controller.addSubject(Map.of(
                "name", "Mathematics",
                "subjectCode", "MATH",
                "category", "Core",
                "userId", "12"));

        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        verify(subjectRepository, never()).save(any(Subject.class));
    }

    @Test
    void rejectsNonTeacherAssignmentWhenUpdatingSubject() {
        SubjectRepository subjectRepository = mock(SubjectRepository.class);
        UserRepository userRepository = mock(UserRepository.class);
        SubjectController controller = new SubjectController(subjectRepository, userRepository);
        Subject subject = new Subject();
        when(subjectRepository.findById(5L)).thenReturn(Optional.of(subject));
        User staff = new User();
        staff.setRole(Role.MANAGER);
        when(userRepository.findById(12L)).thenReturn(Optional.of(staff));

        var response = controller.updateSubject(5L, Map.of(
                "name", "Mathematics",
                "subjectCode", "MATH",
                "category", "Core",
                "userId", "12"));

        assertEquals(HttpStatus.BAD_REQUEST, response.getStatusCode());
        verify(subjectRepository, never()).save(any(Subject.class));
    }
}
