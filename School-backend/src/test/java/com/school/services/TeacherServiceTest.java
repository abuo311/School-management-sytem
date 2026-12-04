package com.school.services;

import com.school.entities.Teacher;
import com.school.entities.User;
import com.school.repositories.TeacherRepository;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class TeacherServiceTest {

    @Test
    void doesNotCreateOrRetainTeacherUserLinks() {
        TeacherRepository teacherRepository = mock(TeacherRepository.class);
        TeacherService service = new TeacherService(teacherRepository);
        when(teacherRepository.save(any(Teacher.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        User user = new User();
        user.setId(8L);
        Teacher newTeacher = new Teacher();
        newTeacher.setUser(user);

        assertNull(service.saveTeacher(newTeacher).getUser());

        Teacher existingTeacher = new Teacher();
        existingTeacher.setUser(user);
        Teacher update = new Teacher();
        update.setUser(user);
        when(teacherRepository.findById(2L)).thenReturn(Optional.of(existingTeacher));

        assertNull(service.updateTeacher(2L, update).getUser());
    }

    @Test
    void reportsTeacherDeletionOnlyWhenTheRecordExistsAndIsFlushed() {
        TeacherRepository teacherRepository = mock(TeacherRepository.class);
        TeacherService service = new TeacherService(teacherRepository);
        Teacher teacher = new Teacher();
        when(teacherRepository.findById(3L)).thenReturn(Optional.of(teacher));

        assertTrue(service.deleteTeacher(3L));

        verify(teacherRepository).delete(teacher);
        verify(teacherRepository).flush();

        when(teacherRepository.findById(4L)).thenReturn(Optional.empty());

        assertFalse(service.deleteTeacher(4L));
        verify(teacherRepository, times(1)).delete(any(Teacher.class));
    }
}
