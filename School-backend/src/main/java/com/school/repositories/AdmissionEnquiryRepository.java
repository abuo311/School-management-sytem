package com.school.repositories;

import com.school.entities.AdmissionEnquiry;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AdmissionEnquiryRepository extends JpaRepository<AdmissionEnquiry, Long> {
    List<AdmissionEnquiry> findAllByOrderByCreatedAtDesc();
}
