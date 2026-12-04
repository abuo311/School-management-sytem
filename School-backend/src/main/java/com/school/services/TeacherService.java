package com.school.services;

import com.school.entities.Role;
import com.school.entities.Teacher;
import com.school.entities.User;
import com.school.repositories.TeacherRepository;
import com.school.repositories.UserRepository;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;

@Service
public class TeacherService {

    private final TeacherRepository teacherRepository;
    private final UserRepository userRepository;

    public TeacherService(TeacherRepository teacherRepository, UserRepository userRepository) {
        this.teacherRepository = teacherRepository;
        this.userRepository = userRepository;
    }

    public List<Teacher> getAllTeachers() {
        return teacherRepository.findAll();
    }

    public Teacher saveTeacher(Teacher teacher) {
        teacher.setUser(resolveTeacherUser(teacher, null));
        return teacherRepository.save(teacher);
    }

    public Teacher updateTeacher(Long id, Teacher teacherDetails) {
        return teacherRepository.findById(id).map(teacher -> {
            teacher.setFirstName(teacherDetails.getFirstName());
            teacher.setLastName(teacherDetails.getLastName());
            teacher.setEmail(teacherDetails.getEmail());
            teacher.setSpecialization(teacherDetails.getSpecialization());
            if (teacherDetails.getProfilePhoto() != null) {
                teacher.setProfilePhoto(teacherDetails.getProfilePhoto());
            }
            
            teacher.setUser(resolveTeacherUser(teacherDetails, id));
            return teacherRepository.save(teacher);
        }).orElseThrow(() -> new RuntimeException("Teacher not found with id " + id));
    }

    private User resolveTeacherUser(Teacher teacherDetails, Long teacherId) {
        Long userId = teacherDetails.getUser() == null ? null : teacherDetails.getUser().getId();
        if (userId == null) {
            throw new IllegalArgumentException("Link this teacher profile to an active TEACHER account.");
        }

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("The selected teacher account was not found."));
        if (user.getRole() != Role.TEACHER || !user.isEnabled()) {
            throw new IllegalArgumentException("Select an active account with the TEACHER role.");
        }

        boolean linkedToAnotherTeacher = teacherRepository.findByUser_IdIn(List.of(userId)).stream()
                .anyMatch(existing -> !Objects.equals(existing.getId(), teacherId));
        if (linkedToAnotherTeacher) {
            throw new IllegalArgumentException("This account is already linked to another teacher profile.");
        }
        return user;
    }

    public boolean deleteTeacher(Long id) {
        return teacherRepository.findById(id).map(teacher -> {
            teacherRepository.delete(teacher);
            teacherRepository.flush();
            return true;
        }).orElse(false);
    }
}