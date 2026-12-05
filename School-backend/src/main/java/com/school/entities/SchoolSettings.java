package com.school.entities;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "school_settings")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class SchoolSettings {
    @Id
    private Long id = 1L;

    private String schoolName;
    @Column(length = 10)
    private String studentIdPrefix;
    private String motto;
    private String address;
    private String phone;
    private String email;
    private String academicYear;
    private String currentTerm;
    private String headMasterName;
    private String headMasterRemark;
    private String teacherRemark;

    private Double canteenFeeAmount = 0d;
    private String canteenFeeFrequency = "TERMLY";

    @Column(columnDefinition = "TEXT")
    private String nextTermBegins;

    private Double nextTermFees;

    @Column(precision = 12, scale = 2)
    private BigDecimal applicationFee;

    @Column(columnDefinition = "TEXT")
    private String reportSmsTemplate;

    @Lob
    @Column(name = "logo_url", columnDefinition = "LONGTEXT")
    private String logoUrl;

    @Lob
    @Column(name = "admissions_background_url", columnDefinition = "LONGTEXT")
    private String admissionsBackgroundUrl;

    @Lob
    @Column(name = "about_background_url", columnDefinition = "LONGTEXT")
    private String aboutBackgroundUrl;

    @Lob
    @Column(name = "enquiry_background_url", columnDefinition = "LONGTEXT")
    private String enquiryBackgroundUrl;

    @Lob
    @Column(name = "application_background_url", columnDefinition = "LONGTEXT")
    private String applicationBackgroundUrl;

    @Lob
    @Column(name = "head_teacher_sign", columnDefinition = "LONGTEXT")
    private String headTeacherSign;

    @Lob
    @Column(name = "school_stamp", columnDefinition = "LONGTEXT")
    private String schoolStamp;

    // Fixed: Changed from @ElementCollection to @OneToMany with CascadeType.ALL
    // to give the collection table its own auto-increment primary key
    @OneToMany(cascade = CascadeType.ALL, fetch = FetchType.EAGER, orphanRemoval = true)
    @JoinColumn(name = "settings_id")
    private List<FormMasterData> formMasters = new ArrayList<>();

    @OneToMany(cascade = CascadeType.ALL, fetch = FetchType.EAGER, orphanRemoval = true)
    @JoinColumn(name = "settings_id")
    private List<StaffRemarkData> staffRemarks = new ArrayList<>();

    @OneToMany(cascade = CascadeType.ALL, fetch = FetchType.EAGER, orphanRemoval = true)
    @JoinColumn(name = "settings_id")
    @OrderColumn(name = "display_order")
    private List<SchoolActivityData> activities = new ArrayList<>();
}

// Fixed: Promoted from @Embeddable to @Entity to satisfy the cloud MySQL
// primary key restriction
@Entity
@Table(name = "form_masters_list")
@Data
@NoArgsConstructor
@AllArgsConstructor
class FormMasterData {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id; // This satisfies sql_require_primary_key

    private String name;

    @Lob
    @Column(columnDefinition = "LONGTEXT")
    private String signature;
}

@Entity
@Table(name = "staff_remarks_list")
@Data
@NoArgsConstructor
@AllArgsConstructor
class StaffRemarkData {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String staffName;

    @Lob
    @Column(columnDefinition = "LONGTEXT")
    private String remarks;
}