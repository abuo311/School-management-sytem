package com.school.controllers;

import com.school.entities.SchoolSettings;
import com.school.repositories.SettingsRepository;
import com.school.services.SchoolBrandingService;
import com.school.services.SystemResetService;
import org.springframework.web.server.ResponseStatusException;
import org.junit.jupiter.api.Test;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SettingsControllerTest {

    @Test
    void updatesAutomaticallyGeneratedPrefixWhenSchoolNameChanges() {
        SettingsRepository settingsRepository = mock(SettingsRepository.class);
        SchoolSettings existing = new SchoolSettings();
        existing.setSchoolName("Presby Preparatory School");
        existing.setStudentIdPrefix("PPS");
        when(settingsRepository.findFirstByOrderByIdAsc()).thenReturn(Optional.of(existing));
        when(settingsRepository.save(existing)).thenReturn(existing);

        SchoolSettings update = new SchoolSettings();
        update.setSchoolName("Presby College");
        update.setStudentIdPrefix("PPS");

        SettingsController controller = new SettingsController(
                settingsRepository, mock(SchoolBrandingService.class), mock(SystemResetService.class));

        controller.updateSettings(update);

        assertEquals("PC", existing.getStudentIdPrefix());
    }

    @Test
    void preservesManuallyConfiguredPrefixWhenSchoolNameChanges() {
        SettingsRepository settingsRepository = mock(SettingsRepository.class);
        SchoolSettings existing = new SchoolSettings();
        existing.setSchoolName("Presby Preparatory School");
        existing.setStudentIdPrefix("CUSTOM");
        when(settingsRepository.findFirstByOrderByIdAsc()).thenReturn(Optional.of(existing));
        when(settingsRepository.save(existing)).thenReturn(existing);

        SchoolSettings update = new SchoolSettings();
        update.setSchoolName("Presby College");
        update.setStudentIdPrefix("CUSTOM");

        SettingsController controller = new SettingsController(
                settingsRepository, mock(SchoolBrandingService.class), mock(SystemResetService.class));

        controller.updateSettings(update);

        assertEquals("CUSTOM", existing.getStudentIdPrefix());
    }

    @Test
    void savesAdmissionsAndApplicationBackgrounds() {
        SettingsRepository settingsRepository = mock(SettingsRepository.class);
        SchoolSettings existing = new SchoolSettings();
        when(settingsRepository.findFirstByOrderByIdAsc()).thenReturn(Optional.of(existing));
        when(settingsRepository.save(existing)).thenReturn(existing);

        SchoolSettings update = new SchoolSettings();
        update.setAdmissionsBackgroundUrl("data:image/jpeg;base64,/9j/2Q==");
        update.setAboutBackgroundUrl("data:image/png;base64,iVBORw0KGgo=");
        update.setEnquiryBackgroundUrl("data:image/png;base64,iVBORw0KGgo=");
        update.setApplicationBackgroundUrl("data:image/webp;base64,UklGRg==");

        SettingsController controller = new SettingsController(
                settingsRepository, mock(SchoolBrandingService.class), mock(SystemResetService.class));

        controller.updateSettings(update);

        assertEquals(update.getAdmissionsBackgroundUrl(), existing.getAdmissionsBackgroundUrl());
        assertEquals(update.getAboutBackgroundUrl(), existing.getAboutBackgroundUrl());
        assertEquals(update.getEnquiryBackgroundUrl(), existing.getEnquiryBackgroundUrl());
        assertEquals(update.getApplicationBackgroundUrl(), existing.getApplicationBackgroundUrl());
    }

    @Test
    void rejectsNonImageBackgroundData() {
        SettingsRepository settingsRepository = mock(SettingsRepository.class);
        SchoolSettings update = new SchoolSettings();
        update.setAdmissionsBackgroundUrl("javascript:alert(1)");

        SettingsController controller = new SettingsController(
                settingsRepository, mock(SchoolBrandingService.class), mock(SystemResetService.class));

        assertThrows(ResponseStatusException.class, () -> controller.updateSettings(update));
    }
}
