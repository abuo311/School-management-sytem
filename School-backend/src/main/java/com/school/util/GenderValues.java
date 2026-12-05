package com.school.util;

import java.util.Locale;

public final class GenderValues {
    private GenderValues() {
    }

    public static String normalize(String gender) {
        if (gender == null || gender.isBlank()) {
            return null;
        }

        String normalized = gender.trim().toUpperCase(Locale.ROOT).replace(' ', '_');
        return switch (normalized) {
            case "MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY" -> normalized;
            default -> null;
        };
    }
}
