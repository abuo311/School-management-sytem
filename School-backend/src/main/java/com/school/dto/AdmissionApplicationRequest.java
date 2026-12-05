package com.school.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record AdmissionApplicationRequest(
        @NotBlank @Size(max = 120) String studentName,
        @NotBlank @Pattern(regexp = "(?i)MALE|FEMALE|OTHER|PREFER_NOT_TO_SAY") String gender,
        @Size(max = 2800000) String profilePhoto,
        @NotNull @PastOrPresent LocalDate dateOfBirth,
        @NotBlank @Size(max = 100) String classApplyingFor,
        @Size(max = 150) String previousSchool,
        @NotBlank @Size(max = 120) String guardianName,
        @NotBlank @Size(max = 40) String guardianPhone,
        @NotBlank @Size(max = 60) String guardianRelationship,
        @Size(max = 1000) String notes) {
}
