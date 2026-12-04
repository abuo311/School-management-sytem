package com.school.repositories;

import com.school.entities.AdmissionPayment;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Optional;

public interface AdmissionPaymentRepository extends JpaRepository<AdmissionPayment, Long> {
    Optional<AdmissionPayment> findByReference(String reference);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT payment FROM AdmissionPayment payment WHERE payment.reference = :reference")
    Optional<AdmissionPayment> findByReferenceForUpdate(@Param("reference") String reference);

    @Query("""
            SELECT SUM(payment.amount)
            FROM AdmissionPayment payment
            WHERE UPPER(payment.status) IN ('SUCCESS', 'DUPLICATE_SUCCESS')
              AND UPPER(payment.currency) = 'GHS'
            """)
    BigDecimal sumSuccessfulGhsPayments();
}
