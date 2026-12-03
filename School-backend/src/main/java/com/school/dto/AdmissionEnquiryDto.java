package com.school.dto;

import java.time.LocalDateTime;

public record AdmissionEnquiryDto(
        Long id,
        String name,
        String email,
        String phone,
        String subject,
        String message,
        String status,
        LocalDateTime createdAt) {
}
