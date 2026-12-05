package com.school.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record AdmissionApplicationDto(
        Long id,
        String applicationReference,
        String applicantEmail,
        String studentName,
        String gender,
        String profilePhoto,
        LocalDate dateOfBirth,
        String classApplyingFor,
        String previousSchool,
        String guardianName,
        String guardianPhone,
        String guardianRelationship,
        String notes,
        BigDecimal applicationFee,
        String currency,
        String paymentReference,
        String status,
        LocalDateTime createdAt,
        LocalDateTime paidAt,
        LocalDateTime enrolledAt,
        BigDecimal entranceExamScore,
        String studentAdmissionNumber,
        String emailNotificationStatus,
        String smsNotificationStatus,
        LocalDateTime archivedAt,
        String archivedBy) {
}
