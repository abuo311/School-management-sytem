package com.school.dto;

import jakarta.validation.constraints.NotBlank;

public record AdmissionPaymentVerificationRequest(@NotBlank String reference) {
}
