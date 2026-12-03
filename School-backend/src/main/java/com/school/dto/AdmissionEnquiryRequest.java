package com.school.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AdmissionEnquiryRequest(
        @NotBlank @Size(max = 120) String name,
        @NotBlank @Email @Size(max = 150) String email,
        @Size(max = 40) String phone,
        @NotBlank @Size(max = 150) String subject,
        @NotBlank @Size(max = 2000) String message) {
}
