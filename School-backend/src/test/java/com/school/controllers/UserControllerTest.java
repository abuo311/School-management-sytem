package com.school.controllers;

import com.school.entities.Role;
import com.school.entities.User;
import com.school.repositories.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class UserControllerTest {

    @Test
    void returnsConflictWhenUserIsReferencedBySchoolRecords() {
        UserRepository userRepository = mock(UserRepository.class);
        UserController controller = new UserController();
        ReflectionTestUtils.setField(controller, "userRepository", userRepository);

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
}
