package com.school.dto;

import java.math.BigDecimal;
import java.util.List;

public record PublicSchoolInfoDto(
        String schoolName,
        String motto,
        String address,
        String phone,
        String email,
        String academicYear,
        String currentTerm,
        String headMasterName,
        String logoUrl,
        String admissionsBackgroundUrl,
        String aboutBackgroundUrl,
        String enquiryBackgroundUrl,
        String applicationBackgroundUrl,
        List<String> classes,
        BigDecimal applicationFee,
        String currency,
        List<PublicSchoolActivityDto> activities) {
}
