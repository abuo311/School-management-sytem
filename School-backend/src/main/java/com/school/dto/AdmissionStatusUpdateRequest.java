package com.school.dto;

import jakarta.validation.constraints.NotBlank;

public record AdmissionStatusUpdateRequest(@NotBlank String status) {
}
