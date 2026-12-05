package com.school.repositories;

import com.school.entities.AdmissionApplication;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;

public interface AdmissionApplicationRepository extends JpaRepository<AdmissionApplication, Long> {
    long countByArchivedAtIsNull();

    long countByArchivedAtIsNullAndStatus(String status);

    long countByArchivedAtIsNullAndGenderIgnoreCase(String gender);

    Optional<AdmissionApplication> findFirstByApplicant_UsernameAndArchivedAtIsNullOrderByCreatedAtDesc(String username);

    List<AdmissionApplication> findAllByApplicant_UsernameAndArchivedAtIsNullOrderByCreatedAtDesc(String username);

    List<AdmissionApplication> findAllByArchivedAtIsNullOrderByCreatedAtDesc();

    List<AdmissionApplication> findAllByArchivedAtIsNotNullOrderByCreatedAtDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT application FROM AdmissionApplication application WHERE application.id = :id")
    Optional<AdmissionApplication> findByIdForUpdate(@Param("id") Long id);
}
