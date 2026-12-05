package com.school.controllers;

import com.school.dto.PasswordChangeRequest;
import com.school.entities.Role;
import com.school.entities.Teacher;
import com.school.entities.User;
import com.school.repositories.TeacherRepository;
import com.school.repositories.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Optional;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class UserControllerTest {

    @Test
    void returnsOnlyActiveUnassignedTeacherAccounts() {
        UserRepository userRepository = mock(UserRepository.class);
        UserController controller = new UserController();
        ReflectionTestUtils.setField(controller, "userRepository", userRepository);

        User teacherAccount = new User();
        teacherAccount.setRole(Role.TEACHER);
        teacherAccount.setEnabled(true);
        User inactiveTeacherAccount = new User();
        inactiveTeacherAccount.setRole(Role.TEACHER);
        inactiveTeacherAccount.setEnabled(false);
        User managerAccount = new User();
        managerAccount.setRole(Role.MANAGER);
        managerAccount.setEnabled(true);
        when(userRepository.findUnassignedUsers())
                .thenReturn(List.of(teacherAccount, inactiveTeacherAccount, managerAccount));

        var response = controller.getUnassignedUsers();

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals(List.of(teacherAccount), response.getBody());
    }

    @Test
    void returnsConflictWhenUserIsReferencedBySchoolRecords() {
        UserRepository userRepository = mock(UserRepository.class);
        TeacherRepository teacherRepository = mock(TeacherRepository.class);
        UserController controller = new UserController();
        ReflectionTestUtils.setField(controller, "userRepository", userRepository);
        ReflectionTestUtils.setField(controller, "teacherRepository", teacherRepository);

        User administrator = new User();
        administrator.setUsername("admin");
        administrator.setRole(Role.SUPER_ADMIN);
        User staff = new User();
        staff.setId(12L);
        staff.setRole(Role.TEACHER);
        UserDetails currentUser = mock(UserDetails.class);
        when(currentUser.getUsername()).thenReturn("admin");
        when(userRepository.findByUsername("admin")).thenReturn(Optional.of(administrator));
        when(userRepository.findById(12L)).thenReturn(Optional.of(staff));
        when(teacherRepository.findByUser_IdIn(List.of(12L))).thenReturn(List.of());
        doThrow(new DataIntegrityViolationException("foreign key constraint"))
                .when(userRepository).flush();

        var response = controller.deleteUser(12L, currentUser);

        assertEquals(HttpStatus.CONFLICT, response.getStatusCode());
        assertEquals(
                "This user account is linked to existing school records. Reassign or remove those records before deleting the account.",
                response.getBody());
        verify(userRepository).delete(staff);
        verify(userRepository).flush();
    }

    @Test
    void unlinksTeacherProfileBeforeDeletingItsUserAccount() {
        UserRepository userRepository = mock(UserRepository.class);
        TeacherRepository teacherRepository = mock(TeacherRepository.class);
        UserController controller = new UserController();
        ReflectionTestUtils.setField(controller, "userRepository", userRepository);
        ReflectionTestUtils.setField(controller, "teacherRepository", teacherRepository);

        User administrator = new User();
        administrator.setUsername("admin");
        administrator.setRole(Role.SUPER_ADMIN);
        User staff = new User();
        staff.setId(12L);
        staff.setRole(Role.TEACHER);
        Teacher teacher = new Teacher();
        teacher.setUser(staff);

        UserDetails currentUser = mock(UserDetails.class);
        when(currentUser.getUsername()).thenReturn("admin");
        when(userRepository.findByUsername("admin")).thenReturn(Optional.of(administrator));
        when(userRepository.findById(12L)).thenReturn(Optional.of(staff));
        when(teacherRepository.findByUser_IdIn(List.of(12L))).thenReturn(List.of(teacher));

        var response = controller.deleteUser(12L, currentUser);

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertNull(teacher.getUser());
        verify(teacherRepository).saveAllAndFlush(List.of(teacher));
        verify(userRepository).delete(staff);
        verify(userRepository).flush();
    }

    @Test
    void changesOwnPasswordOnlyAfterVerifyingCurrentPassword() {
        UserRepository userRepository = mock(UserRepository.class);
        PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
        UserController controller = new UserController();
        ReflectionTestUtils.setField(controller, "userRepository", userRepository);
        ReflectionTestUtils.setField(controller, "passwordEncoder", passwordEncoder);

        User student = new User();
        student.setUsername("ADM-10");
        student.setPassword("old-hash");
        UserDetails currentUser = mock(UserDetails.class);
        when(currentUser.getUsername()).thenReturn("ADM-10");
        when(userRepository.findByUsername("ADM-10")).thenReturn(Optional.of(student));
        when(passwordEncoder.matches("ADM-10", "old-hash")).thenReturn(true);
        when(passwordEncoder.encode("MyNewPass123")).thenReturn("new-hash");

        var response = controller.changeOwnPassword(
                new PasswordChangeRequest("ADM-10", "MyNewPass123"), currentUser);

        assertEquals(HttpStatus.OK, response.getStatusCode());
        assertEquals("new-hash", student.getPassword());
        verify(userRepository).save(student);
    }

    @Test
    void doesNotChangePasswordWhenCurrentPasswordIsIncorrect() {
        UserRepository userRepository = mock(UserRepository.class);
        PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
        UserController controller = new UserController();
        ReflectionTestUtils.setField(controller, "userRepository", userRepository);
        ReflectionTestUtils.setField(controller, "passwordEncoder", passwordEncoder);

        User student = new User();
        student.setUsername("ADM-10");
        student.setPassword("old-hash");
        UserDetails currentUser = mock(UserDetails.class);
        when(currentUser.getUsername()).thenReturn("ADM-10");
        when(userRepository.findByUsername("ADM-10")).thenReturn(Optional.of(student));
        when(passwordEncoder.matches("wrong-password", "old-hash")).thenReturn(false);

        var response = controller.changeOwnPassword(
                new PasswordChangeRequest("wrong-password", "MyNewPass123"), currentUser);

        assertEquals(HttpStatus.UNAUTHORIZED, response.getStatusCode());
        assertEquals("old-hash", student.getPassword());
        verify(userRepository, org.mockito.Mockito.never()).save(student);
    }
}
