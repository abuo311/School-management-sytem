package com.school.entities;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Getter
@Setter
@Entity
@Table(name = "admission_applications")
public class AdmissionApplication {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 50)
    private String applicationReference;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "applicant_id", nullable = false)
    private User applicant;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "enrolled_student_id", unique = true)
    private Student enrolledStudent;

    @Column(nullable = false, length = 120)
    private String studentName;

    @Column(length = 30)
    private String gender;

    @Lob
    @Column(name = "profile_photo", columnDefinition = "LONGTEXT")
    private String profilePhoto;

    @Column(nullable = false)
    private LocalDate dateOfBirth;

    @Column(nullable = false, length = 100)
    private String classApplyingFor;

    @Column(length = 150)
    private String previousSchool;

    @Column(nullable = false, length = 120)
    private String guardianName;

    @Column(nullable = false, length = 40)
    private String guardianPhone;

    @Column(nullable = false, length = 60)
    private String guardianRelationship;

    @Column(length = 1000)
    private String notes;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal applicationFee;

    @Column(nullable = false, length = 3)
    private String currency;

    @Column(unique = true, length = 100)
    private String paymentReference;

    @Column(length = 1000)
    private String authorizationUrl;

    @Column(nullable = false, length = 30)
    private String status;

    @Column(precision = 5, scale = 2)
    private BigDecimal entranceExamScore;

    @Column(length = 20)
    private String emailNotificationStatus = "NOT_SENT";

    @Column(length = 20)
    private String smsNotificationStatus = "NOT_SENT";

    @Column(nullable = false)
    private LocalDateTime createdAt;

    private LocalDateTime paidAt;
    private LocalDateTime enrolledAt;

    private LocalDateTime archivedAt;

    @Column(length = 255)
    private String archivedBy;
}
