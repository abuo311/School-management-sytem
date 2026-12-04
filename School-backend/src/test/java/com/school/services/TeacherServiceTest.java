package com.school.services;

import com.school.entities.Role;
import com.school.entities.Teacher;
import com.school.entities.User;
import com.school.repositories.TeacherRepository;
import com.school.repositories.UserRepository;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TeacherServiceTest {

    @Test
    void linksNewTeacherProfileToTheSelectedTeacherAccount() {
        TeacherRepository teacherRepository = mock(TeacherRepository.class);
        UserRepository userRepository = mock(UserRepository.class);
        TeacherService service = new TeacherService(teacherRepository, userRepository);
        User user = activeTeacherAccount(8L);
        when(userRepository.findById(8L)).thenReturn(Optional.of(user));
        when(teacherRepository.findByUser_IdIn(List.of(8L))).thenReturn(List.of());
        when(teacherRepository.save(any(Teacher.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        Teacher teacher = new Teacher();
        teacher.setUser(userReference(8L));

        assertSame(user, service.saveTeacher(teacher).getUser());
    }

    @Test
    void allowsUpdatingAProfileWithItsExistingLinkedAccount() {
        TeacherRepository teacherRepository = mock(TeacherRepository.class);
        UserRepository userRepository = mock(UserRepository.class);
        TeacherService service = new TeacherService(teacherRepository, userRepository);
        User user = activeTeacherAccount(8L);
        Teacher existingTeacher = new Teacher();
        existingTeacher.setId(2L);
        existingTeacher.setUser(user);
        Teacher update = new Teacher();
        update.setUser(userReference(8L));
        when(teacherRepository.findById(2L)).thenReturn(Optional.of(existingTeacher));
        when(userRepository.findById(8L)).thenReturn(Optional.of(user));
        when(teacherRepository.findByUser_IdIn(List.of(8L))).thenReturn(List.of(existingTeacher));
        when(teacherRepository.save(any(Teacher.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        assertSame(user, service.updateTeacher(2L, update).getUser());
    }

    @Test
    void rejectsAccountsThatAreNotActiveTeacherAccountsOrAlreadyLinked() {
        TeacherRepository teacherRepository = mock(TeacherRepository.class);
        UserRepository userRepository = mock(UserRepository.class);
        TeacherService service = new TeacherService(teacherRepository, userRepository);
        Teacher teacher = new Teacher();
        teacher.setUser(userReference(8L));
        User manager = new User();
        manager.setId(8L);
        manager.setRole(Role.MANAGER);
        when(userRepository.findById(8L)).thenReturn(Optional.of(manager));

        assertThrows(IllegalArgumentException.class, () -> service.saveTeacher(teacher));

        User user = activeTeacherAccount(8L);
        Teacher otherTeacher = new Teacher();
        otherTeacher.setId(4L);
        when(userRepository.findById(8L)).thenReturn(Optional.of(user));
        when(teacherRepository.findByUser_IdIn(List.of(8L))).thenReturn(List.of(otherTeacher));

        IllegalArgumentException exception = assertThrows(
                IllegalArgumentException.class, () -> service.saveTeacher(teacher));
        assertEquals("This account is already linked to another teacher profile.", exception.getMessage());
    }

    @Test
    void reportsTeacherDeletionOnlyWhenTheRecordExistsAndIsFlushed() {
        TeacherRepository teacherRepository = mock(TeacherRepository.class);
        UserRepository userRepository = mock(UserRepository.class);
        TeacherService service = new TeacherService(teacherRepository, userRepository);
        Teacher teacher = new Teacher();
        when(teacherRepository.findById(3L)).thenReturn(Optional.of(teacher));

        assertTrue(service.deleteTeacher(3L));

        verify(teacherRepository).delete(teacher);
        verify(teacherRepository).flush();

        when(teacherRepository.findById(4L)).thenReturn(Optional.empty());

        assertFalse(service.deleteTeacher(4L));
        verify(teacherRepository, times(1)).delete(any(Teacher.class));
    }

    private User activeTeacherAccount(Long id) {
        User user = new User();
        user.setId(id);
        user.setRole(Role.TEACHER);
        user.setEnabled(true);
        return user;
    }

    private User userReference(Long id) {
        User user = new User();
        user.setId(id);
        return user;
    }
}
