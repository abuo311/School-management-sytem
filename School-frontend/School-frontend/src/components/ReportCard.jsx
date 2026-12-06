import React, { useState, useEffect } from 'react';
import * as bootstrap from 'bootstrap';
import { Printer, Download, Mail, MessageSquare, Loader2 } from 'lucide-react';
import API, { getSchoolSettings } from '../services/api.js';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';

const ReportCard = () => {
    const [classes, setClasses] = useState([]);
    const [students, setStudents] = useState([]);
    const [selectedClass, setSelectedClass] = useState('');
    const [selectedStudentId, setSelectedStudentId] = useState('');
    const [term, setTerm] = useState('Term 1');
    const [reports, setReports] = useState([]);
    const [settings, setSettings] = useState({ schoolName: 'EDUMANAGER', formMasters: [] });
    const [loading, setLoading] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);

    const showToast = (message, type = 'success') => {
        const toastEl = document.getElementById('reportToast');
        if (!toastEl) return;
        const toastBody = toastEl.querySelector('.toast-body');
        toastEl.className = `toast align-items-center text-white border-0 bg-${type === 'success' ? 'success' : 'danger'}`;
        toastBody.innerText = message;
        const toast = new bootstrap.Toast(toastEl);
        toast.show();
    };

    const getOrdinal = (n) => {
        if (!n) return 'N/A';
        const s = ["th", "st", "nd", "rd"], v = n % 100;
        return n + (s[(v - 20) % 10] || s[v] || s[0]);
    };

    const getStudentInitials = (name = '') => {
        return name
            .split(' ')
            .filter(Boolean)
            .slice(0, 2)
            .map((part) => part[0]?.toUpperCase() || '')
            .join('') || 'ST';
    };

    useEffect(() => {
        const fetchSettings = async () => {
            try {
                const res = await getSchoolSettings();
                setSettings({
                    ...res.data,
                    schoolName: res.data?.schoolName || 'EDUMANAGER',
                    formMasters: res.data?.formMasters || [] 
                });
            } catch (err) { console.error("Error loading settings:", err); }
        };
        fetchSettings();
    }, []);

    useEffect(() => {
        const fetchClasses = async () => {
            try {
                const res = await API.get('/classes');
                if (res.data) setClasses(res.data);
            } catch (err) { console.error("Error fetching classes:", err); }
        };
        fetchClasses();
    }, []);

    useEffect(() => {
        setStudents([]);
        setSelectedStudentId('');
        if (!selectedClass) return;
        const fetchStudents = async () => {
            try {
                const res = await API.get(`/students/class/${encodeURIComponent(selectedClass)}`);
                setStudents(Array.isArray(res.data) ? res.data : []);
            } catch (err) { showToast("Failed to load student list", "danger"); }
        };
        fetchStudents();
    }, [selectedClass]);

    const groupResultsByStudent = (data) => {
        if (!data || !Array.isArray(data)) return [];
        const currentClassObj = classes.find(c => c.className === selectedClass);
        const assignedMasterName = currentClassObj?.formMasterName || null;

        const groupedMap = data.reduce((acc, curr) => {
            const studentId = curr.student.id;
            if (!acc[studentId]) {
                acc[studentId] = {
                    studentId: studentId,
                    studentName: `${curr.student.firstName} ${curr.student.lastName}`,
                    studentPhoto: curr.student.studentPhoto || curr.student.photo || '',
                    parentPhone: curr.student.parentContact || curr.student.parentPhone,
                    parentEmail: curr.student.parentEmail,
                    academicYear: curr.academicYear,
                    formMasterName: assignedMasterName,
                    subjects: [],
                    totalScore: 0,
                };
            }
            acc[studentId].subjects.push({
                subjectName: curr.subject,
                score: curr.totalScore,
                grade: curr.grade,
                remarks: curr.remarks || 'Satisfactory'
            });
            acc[studentId].totalScore += curr.totalScore;
            return acc;
        }, {});

        const studentList = Object.values(groupedMap).sort((a, b) => b.totalScore - a.totalScore);
        const classSize = studentList.length;
        let currentPosition = 0;
        let lastScore = -1;
        let studentsProcessed = 0;

        return studentList.map((report) => {
            studentsProcessed++;
            if (report.totalScore !== lastScore) currentPosition = studentsProcessed;
            lastScore = report.totalScore;
            return { ...report, position: currentPosition, classSize: classSize };
        });
    };

    const getMasterSignature = (name) => {
        if (!name || !settings.formMasters) return null;
        const master = settings.formMasters.find(m => m.name === name);
        return master ? master.signature : null;
    };

    const formatCurrency = (value) => {
        const amount = Number(value || 0);
        return `GHS ${amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    };

    const loadFeeSummary = async (report) => {
        try {
            const res = await API.get(`/fees/student/${report.studentId}`);
            const history = Array.isArray(res.data) ? res.data : [];
            const latestByCycle = new Map();

            history.forEach((item) => {
                const cycleKey = `${item.term || 'default'}|${item.academicYear || 'default'}`;
                const current = latestByCycle.get(cycleKey);
                if (!current || (item.id && current.id && item.id > current.id) || (item.datePaid && current.datePaid && item.datePaid > current.datePaid)) {
                    latestByCycle.set(cycleKey, item);
                }
            });

            const feesOwed = Array.from(latestByCycle.values()).reduce((sum, item) => {
                const balance = Number(item.balance || 0);
                return sum + (Number.isFinite(balance) ? balance : 0);
            }, 0);

            return { ...report, feesOwed, nextTermFees: Number(settings.nextTermFees || 0) };
        } catch (err) {
            return { ...report, feesOwed: 0, nextTermFees: Number(settings.nextTermFees || 0) };
        }
    };

    const fetchBulkReports = async () => {
        if (!selectedClass) return showToast("Please select a class", "danger");
        setLoading(true);
        try {
            const endpoint = selectedStudentId
                ? `/results/details/student/${selectedStudentId}/term/${term}`
                : `/results/details/class/${encodeURIComponent(selectedClass)}/term/${term}`;
            const res = await API.get(endpoint);
            const grouped = groupResultsByStudent(res.data);
            const enriched = await Promise.all(grouped.map(loadFeeSummary));
            setReports(enriched);
            if (enriched.length > 0) showToast(`${enriched.length} reports loaded!`);
            else showToast("No records found", "danger");
        } catch (err) { 
            showToast("Failed to load reports", "danger"); 
        } finally { 
            setLoading(false); 
        }
    };

    const captureReportCanvas = (element) => html2canvas(element, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff',
        windowWidth: 1024,
        windowHeight: 1448
    });

    const generatePdfBlob = async (studentId) => {
        const element = document.getElementById(`report-page-${studentId}`);
        if (!element) throw new Error("Report element not found");
        const canvas = await captureReportCanvas(element);
        const imgData = canvas.toDataURL('image/png');
        const pdf = new jsPDF('p', 'mm', 'a4');
        pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
        return pdf.output('blob');
    };

    const handleSendIndividual = async (report, method) => {
        if (method === 'whatsapp') {
            const phone = report.parentPhone;
            if (!phone) return showToast("No phone number found", "danger");
            const message = `Hello, this is ${settings.schoolName}. The ${term} report for ${report.studentName} is ready. Total Score: ${report.totalScore}, Position: ${report.position}/${report.classSize}.`;
            window.open(`https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`, '_blank');
        } else {
            if (!report.parentEmail) return showToast("No email found", "danger");
            setActionLoading(true);
            try {
                const pdfBlob = await generatePdfBlob(report.studentId);
                const formData = new FormData();
                formData.append('file', pdfBlob, `Report_${report.studentId}.pdf`);

                await API.post(`/notifications/email/report/student/${report.studentId}/term/${encodeURIComponent(term)}/attachment`, formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
                showToast(`Email sent to ${report.parentEmail}`);
            } catch (err) { 
                console.error(err);
                showToast("Failed to send email attachment", "danger"); 
            } finally { 
                setActionLoading(false); 
            }
        }
    };

    const handleSendBulk = async (method) => {
        if (reports.length === 0) return;
        if (method !== 'email') return showToast("Bulk WhatsApp not supported", "warning");
        if (!window.confirm(`Send ${reports.length} emails? This may take a moment.`)) return;
        
        setActionLoading(true);
        let successCount = 0;
        
        try {
            for (const report of reports) {
                if (!report.parentEmail) continue;
                try {
                    const pdfBlob = await generatePdfBlob(report.studentId);
                    const formData = new FormData();
                    formData.append('file', pdfBlob, 'report.pdf');
                    await API.post(`/notifications/email/report/student/${report.studentId}/term/${encodeURIComponent(term)}/attachment`, formData);
                    successCount++;
                } catch (e) {
                    console.error(`Failed to send for ${report.studentName}`);
                }
            }
            showToast(`Bulk complete: ${successCount} emails sent.`);
        } catch (err) { 
            showToast("Bulk action encountered errors", "danger"); 
        } finally { 
            setActionLoading(false); 
        }
    };

    const downloadPDF = async () => {
        const reportElements = document.querySelectorAll('.report-page');
        if (reportElements.length === 0) return;
        setActionLoading(true);
        const pdf = new jsPDF('p', 'mm', 'a4');
        try {
            for (let i = 0; i < reportElements.length; i++) {
                const element = reportElements[i];
                const canvas = await captureReportCanvas(element);
                const imgData = canvas.toDataURL('image/png');
                if (i > 0) pdf.addPage();
                pdf.addImage(imgData, 'PNG', 0, 0, 210, 297);
            }
            pdf.save(`${selectedClass}_Reports.pdf`);
            showToast("PDF downloaded!");
        } catch (err) { 
            showToast("Error generating PDF", "danger"); 
        } finally { 
            setActionLoading(false); 
        }
    };

    return (
        <div className="container-fluid py-4 bg-light min-vh-100 text-start">
            <style>
                {`
                    @page {
                        size: A4 portrait;
                        margin: 0;
                    }

                    /* Base Desktop Styling */
                    .report-wrapper {
                        width: 100%;
                        padding-bottom: 1rem;
                        display: flex;
                        justify-content: center;
                    }
                    .report-page {
                        display: flex;
                        flex-direction: column;
                        width: 210mm;
                        height: 297mm;
                        max-width: 100%;
                        background: #ffffff;
                        border: 1px solid #dfe3e8;
                        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
                        overflow: hidden;
                        position: relative;
                        box-sizing: border-box;
                        color: #0b1220;
                        font-family: Arial, Helvetica, sans-serif;
                        font-size: 0.9rem;
                        line-height: 1.35;
                    }
                    .report-header {
                        background: linear-gradient(135deg, #0f172a 0%, #1f2937 100%);
                        border-bottom: 3px solid #d4af37;
                        padding: 1rem 1.1rem;
                    }
                    .report-header-logo {
                        width: 68px;
                        height: 68px;
                        object-fit: contain;
                        border-radius: 12px;
                        background: #ffffff;
                        padding: 5px;
                    }
                    .report-headline {
                        letter-spacing: 0.08em;
                        font-size: 1.2rem;
                        font-weight: 800;
                    }
                    .profile-chip {
                        width: 76px;
                        height: 76px;
                        border-radius: 18px;
                        border: 2px solid #d4af37;
                        overflow: hidden;
                        background: #f3f4f6;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        box-shadow: 0 6px 16px rgba(15, 23, 42, 0.08);
                    }
                    .profile-chip img {
                        width: 100%;
                        height: 100%;
                        object-fit: cover;
                    }
                    .profile-chip-fallback {
                        font-size: 1.1rem;
                        font-weight: 800;
                        color: #0f172a;
                    }
                    .report-summary-box {
                        background: #f8fafc;
                        border: 1px solid #dbe1e8;
                        border-left: 4px solid #0f172a;
                        border-radius: 10px;
                        color: #0b1220;
                    }
                    .report-key-stat {
                        background: #ffffff;
                        border: 1px solid #dbe1e8;
                        border-radius: 10px;
                        box-shadow: 0 2px 8px rgba(15, 23, 42, 0.02);
                        color: #0b1220;
                    }
                    .report-table thead th {
                        background: #0f172a;
                        color: #ffffff;
                        font-size: 0.78rem;
                        letter-spacing: 0.06em;
                    }
                    .report-table { font-size: 0.82rem; }
                    .report-table td, .report-table th {
                        border-color: #dfe3e8 !important;
                    }
                    .report-remarks-box {
                        background: #f8fafc;
                        border: 1px solid #dbe1e8;
                        border-radius: 12px;
                        color: #0b1220;
                    }
                    .signature-line {
                        border-top: 2px solid #0f172a;
                        padding-top: 0.35rem;
                    }

                    @media (max-width: 830px) {
                        .report-wrapper {
                            display: flex;
                            justify-content: center;
                            overflow-x: hidden;
                            padding: 0;
                        }
                        .report-page {
                            width: 100%;
                            height: auto;
                            aspect-ratio: 210 / 297;
                            transform: none;
                            transform-origin: top center;
                            margin: 0 !important;
                            flex-shrink: 0;
                            font-size: clamp(0.8rem, 1.8vw, 0.9rem);
                        }
                        .report-header {
                            text-align: center;
                        }
                        .report-page .p-2 {
                            padding: 0.5rem !important;
                        }
                        .report-page .col-3 {
                            flex: 0 0 50%;
                            max-width: 50%;
                        }
                        .report-page .table {
                            font-size: clamp(0.75rem, 1.8vw, 0.82rem);
                        }
                    }

                    @media print {
                        html, body {
                            width: 210mm !important;
                            min-width: 210mm !important;
                            margin: 0 !important;
                            padding: 0 !important;
                        }
                        body * { visibility: hidden; }
                        #report-container, #report-container * { visibility: visible; }
                        #report-container {
                            position: absolute;
                            left: 0;
                            top: 0;
                            width: 210mm !important;
                            margin: 0 !important;
                        }
                        .no-print { display: none !important; }
                        .report-page, .report-header, .report-table thead th {
                            -webkit-print-color-adjust: exact !important;
                            print-color-adjust: exact !important;
                        }
                        .report-wrapper {
                            display: block !important;
                            width: 210mm !important;
                            height: 297mm !important;
                            max-width: none !important;
                            margin: 0 !important;
                            padding: 0 !important;
                            overflow: hidden !important;
                            box-shadow: none !important;
                            break-inside: avoid !important;
                            page-break-inside: avoid !important;
                        }
                        .report-page {
                            display: flex !important;
                            width: 210mm !important;
                            min-width: 210mm !important;
                            max-width: none !important;
                            transform: none !important;
                            height: 297mm !important;
                            min-height: 297mm !important;
                            max-height: 297mm !important;
                            aspect-ratio: auto !important;
                            page-break-after: always !important;
                            break-after: page !important;
                            border: none !important;
                            margin: 0 !important;
                            box-shadow: none !important;
                            overflow: hidden !important;
                            scrollbar-width: none !important;
                            -ms-overflow-style: none !important;
                            font-size: 0.8rem !important;
                            line-height: 1.2 !important;
                        }
                        #report-container > .report-wrapper:last-child .report-page {
                            page-break-after: auto !important;
                            break-after: auto !important;
                        }
                        .report-page .report-header {
                            padding: 6mm !important;
                            text-align: left !important;
                        }
                        .report-page .report-header-logo {
                            width: 58px !important;
                            height: 58px !important;
                        }
                        .report-page .report-headline {
                            font-size: 1.05rem !important;
                        }
                        .report-page .p-2 {
                            padding: 6px !important;
                        }
                        .report-page .col-3 {
                            flex: 0 0 25% !important;
                            max-width: 25% !important;
                        }
                        .report-page .report-table {
                            font-size: 0.72rem !important;
                        }
                        .report-page .report-table th,
                        .report-page .report-table td {
                            padding: 3px 4px !important;
                            line-height: 1.15 !important;
                        }
                        .report-page::-webkit-scrollbar {
                            display: none !important;
                            width: 0 !important;
                            height: 0 !important;
                        }
                        .report-page .border-top .row {
                            display: flex !important;
                            flex-wrap: wrap !important;
                        }
                        .report-page .border-top .col-md-4 {
                            flex: 0 0 33.333% !important;
                            max-width: 33.333% !important;
                            page-break-inside: avoid !important;
                        }
                    }
                    .fw-black { font-weight: 900; }
                    .report-footer-actions { border-top: 1px solid #eee; padding: 15px; background: #f8f9fa; }
                    .spin { animation: spin 1s linear infinite; }
                    @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
                `}
            </style>

            <div className="toast-container position-fixed top-0 end-0 p-3" style={{ zIndex: 1100 }}>
                <div id="reportToast" className="toast align-items-center border-0" role="alert">
                    <div className="d-flex">
                        <div className="toast-body fw-bold"></div>
                        <button type="button" className="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
                    </div>
                </div>
            </div>

            {/* Controls Section */}
            <div className="card border-0 shadow-sm p-4 mb-4 no-print rounded-4 mx-auto" style={{maxWidth: '1200px'}}>
                <div className="row g-3 align-items-end">
                    <div className="col-12 col-sm-6 col-lg-2">
                        <label className="form-label small fw-bold">CLASS</label>
                        <select className="form-select" value={selectedClass} onChange={(e) => setSelectedClass(e.target.value)}>
                            <option value="">Choose...</option>
                            {classes.map(c => <option key={c.id} value={c.className}>{c.className}</option>)}
                        </select>
                    </div>
                    <div className="col-12 col-sm-6 col-lg-2">
                        <label className="form-label small fw-bold">TERM</label>
                        <select className="form-select" value={term} onChange={(e) => setTerm(e.target.value)}>
                            <option value="Term 1">Term 1</option>
                            <option value="Term 2">Term 2</option>
                            <option value="Term 3">Term 3</option>
                        </select>
                    </div>
                    <div className="col-12 col-md-6 col-lg-3">
                        <label className="form-label small fw-bold">STUDENT</label>
                        <select className="form-select" value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)} disabled={!selectedClass}>
                            <option value="">Entire Class</option>
                            {students.map(s => <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}
                        </select>
                    </div>
                    <div className="col-12 col-md-6 col-lg-5 d-flex flex-wrap gap-2">
                        <button className="btn btn-dark fw-bold flex-grow-1" onClick={fetchBulkReports} disabled={loading}>
                            {loading ? <Loader2 className="spin" size={18} /> : "LOAD"}
                        </button>
                        <div className="btn-group flex-grow-0">
                            <button className="btn btn-outline-dark" onClick={() => window.print()} disabled={reports.length === 0}><Printer size={18}/></button>
                            <button className="btn btn-outline-dark" onClick={downloadPDF} disabled={reports.length === 0 || actionLoading}><Download size={18}/></button>
                        </div>
                        <button className="btn btn-primary fw-bold flex-grow-1" onClick={() => handleSendBulk('email')} disabled={reports.length === 0 || actionLoading}>
                            {actionLoading ? <Loader2 className="spin me-1" size={18} /> : <Mail size={18} className="me-1"/>} 
                            BULK EMAIL
                        </button>
                    </div>
                </div>
            </div>

            {/* Report Display Section */}
            <div id="report-container" className="mx-auto" >
                {reports.map((report, index) => (
                    <div key={index} className="report-wrapper mb-5 shadow rounded-3">
                        <div id={`report-page-${report.studentId}`} className="report-page">
                            
                            {/* Header */}
                            <div className="report-header text-white">
                                <div className="d-flex align-items-center justify-content-between gap-3">
                                    <div className="d-flex align-items-center gap-3">
                                        {settings?.logoUrl ? (
                                            <img src={settings.logoUrl} alt="Logo" className="report-header-logo" />
                                        ) : (
                                            <div className="report-header-logo d-flex justify-content-center align-items-center bg-white text-dark fw-bold">S</div>
                                        )}
                                        <div className="text-start text-white">
                                            <div className="report-headline text-uppercase">{settings.schoolName}</div>
                                            <div className="small fw-semibold text-white-50">{settings?.motto || 'Excellence in Learning'}</div>
                                            <div className="small text-white-50">{settings?.address || 'School Address'} | {settings?.phone || 'Phone Number'}</div>
                                        </div>
                                    </div>
                                    <span className="badge bg-white text-dark px-3 py-2 fw-bold rounded-pill">{term.toUpperCase()}</span>
                                </div>
                            </div>

                            <div className="p-2 flex-grow-1 d-flex flex-column justify-content-between" style={{ overflowY: 'hidden', color: '#0b1220' }}>
                                {/* Student Info */}
                                <div className="report-summary-box p-2 mb-2 d-flex align-items-center justify-content-between gap-3">
                                    <div className="d-flex align-items-center gap-3">
                                        <div className="profile-chip">
                                            {report.studentPhoto ? (
                                                <img src={report.studentPhoto} alt={report.studentName} />
                                            ) : (
                                                <span className="profile-chip-fallback">{getStudentInitials(report.studentName)}</span>
                                            )}
                                        </div>
                                        <div>
                                            <small className="d-block text-uppercase fw-bold text-secondary" style={{ fontSize: '0.72rem', letterSpacing: '0.06em' }}>Student Profile</small>
                                            <h5 className="mb-0 text-uppercase fw-black text-dark" style={{ fontSize: '1rem' }}>{report.studentName}</h5>
                                            <div className="small mt-1" style={{ color: '#1f2937' }}>Class: {selectedClass} | {report.academicYear}</div>
                                        </div>
                                    </div>
                                    <div className="text-end">
                                        <div className="small fw-semibold text-secondary">Overall Result</div>
                                        <div className="fw-black text-dark" style={{ fontSize: '1.15rem' }}>{report.totalScore}</div>
                                    </div>
                                </div>

                                {/* Key Stats */}
                                <div className="row g-2 mb-2 text-center">
                                    {[
                                        { label: 'Total Score', value: report.totalScore },
                                        { label: 'Average', value: report.subjects.length > 0 ? `${(report.totalScore / report.subjects.length).toFixed(1)}%` : '0%' },
                                        { label: 'Position', value: getOrdinal(report.position), highlight: true },
                                        { label: 'Class Size', value: report.classSize }
                                    ].map((stat, i) => (
                                        <div className="col-3" key={i}>
                                            <div className={`report-key-stat p-2 ${stat.highlight ? 'border border-dark' : ''}`}>
                                                <small className="d-block fw-bold" style={{ fontSize: '0.72rem', letterSpacing: '0.02em', color: '#111827' }}>{stat.label}</small>
                                                <h5 className="fw-black mb-0" style={{ fontSize: '1rem', color: '#0b1220' }}>{stat.value}</h5>
                                            </div>
                                        </div>
                                    ))}
                                </div>

                                {/* Subjects Table */}
                                <div className="table-responsive" style={{ overflow: 'hidden' }}>
                                    <table className="report-table table table-bordered align-middle mb-2" style={{ marginBottom: '0' }}>
                                        <thead>
                                            <tr>
                                                <th className="px-2 py-1">SUBJECT</th>
                                                <th className="text-center py-1" style={{ width: '80px' }}>SCORE</th>
                                                <th className="text-center py-1" style={{ width: '70px' }}>GRADE</th>
                                                <th className="py-1">REMARKS</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {report.subjects.map((sub, i) => (
                                                <tr key={i}>
                                                    <td className="fw-bold px-2 py-1" style={{ color: '#0b1220' }}>{sub.subjectName}</td>
                                                    <td className="text-center fw-bold py-1" style={{ color: '#0b1220' }}>{sub.score}</td>
                                                    <td className="text-center py-1"><span className="badge bg-light text-dark border border-dark" style={{ fontSize: '0.65rem', color: '#0b1220' }}>{sub.grade}</span></td>
                                                    <td className="py-1" style={{ color: '#111827' }}>{sub.remarks}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* School Notice & Remarks - Horizontal Layout */}
                                <div className="report-remarks-box p-2 mb-2">
                                    <div className="row g-2 mb-2">
                                        <div className="col-md-6">
                                            <small className="text-uppercase fw-bold text-dark" style={{ fontSize: '0.75rem' }}>Fees Owed</small>
                                            <p className="mb-0 fw-black text-dark" style={{ fontSize: '0.95rem' }}>{formatCurrency(report.feesOwed)}</p>
                                        </div>
                                        <div className="col-md-6">
                                            <small className="text-uppercase fw-bold text-dark" style={{ fontSize: '0.75rem' }}>Next Term Fees</small>
                                            <p className="mb-0 fw-black text-dark" style={{ fontSize: '0.95rem' }}>{formatCurrency(report.nextTermFees)}</p>
                                        </div>
                                    </div>
                                    <div className="border-top pt-2">
                                        <div className="row g-2">
                                            <div className="col-md-4">
                                                <p className="mb-1 fw-bold text-dark" style={{ fontSize: '0.78rem' }}>Headmaster's Remark</p>
                                                <p className="mb-1 text-dark" style={{ fontSize: '0.76rem', lineHeight: '1.35' }}>{settings?.headMasterRemark || 'A great effort has been made this term. Keep up the good work.'}</p>
                                            </div>
                                            <div className="col-md-4">
                                                <p className="mb-1 fw-bold text-dark" style={{ fontSize: '0.78rem' }}>Teacher's Remark</p>
                                                <p className="mb-1 text-dark" style={{ fontSize: '0.76rem', lineHeight: '1.35' }}>{settings?.teacherRemark || 'Consistent effort and steady improvement are encouraged.'}</p>
                                            </div>
                                            <div className="col-md-4">
                                                <p className="mb-1 fw-bold text-dark" style={{ fontSize: '0.78rem' }}>Next Term Begins</p>
                                                <p className="mb-0 text-dark" style={{ fontSize: '0.76rem', lineHeight: '1.35' }}>{settings?.nextTermBegins ? new Date(settings.nextTermBegins).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : 'To be announced soon.'}</p>
                                            </div>
                                            {settings?.staffRemarks && Array.isArray(settings.staffRemarks) && settings.staffRemarks.length > 0 && (
                                                <>
                                                    {settings.staffRemarks.map((remark, idx) => (
                                                        <div className="col-md-4" key={idx}>
                                                            <p className="mb-1 fw-bold text-dark" style={{ fontSize: '0.78rem' }}>{remark.staffName || `Staff Remark ${idx + 1}`}</p>
                                                            <p className="mb-1 text-dark" style={{ fontSize: '0.76rem', lineHeight: '1.35' }}>{remark.remarks || 'No remarks.'}</p>
                                                        </div>
                                                    ))}
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Signatures */}
                                <div className="mt-auto pt-2">
                                    <div className="row align-items-end text-center">
                                        <div className="col-4">
                                            <div style={{ height: '35px' }} className="d-flex align-items-end justify-content-center mb-0">
                                                {settings?.headTeacherSign && <img src={settings.headTeacherSign} alt="Sign" style={{ maxHeight: '35px' }} />}
                                            </div>
                                            <div className="signature-line mx-1 pt-1">
                                                <p className="mb-0 fw-bold" style={{ fontSize: '0.72rem', color: '#1a1a1a' }}>HEADMASTER</p>
                                                <small className="text-dark" style={{ fontSize: '0.68rem', color: '#333' }}>{settings?.headMasterName || 'Signatory'}</small>
                                            </div>
                                        </div>
                                        <div className="col-4">
                                            <div style={{ height: '50px' }} className="d-flex align-items-center justify-content-center">
                                                {settings?.schoolStamp && <img src={settings.schoolStamp} alt="Stamp" style={{ maxHeight: '50px', opacity: '0.5' }} />}
                                            </div>
                                            <small className="text-dark fw-bold" style={{ fontSize: '0.68rem', color: '#1a1a1a' }}>OFFICIAL STAMP</small>
                                        </div>
                                        <div className="col-4">
                                            <div style={{ height: '35px' }} className="d-flex align-items-end justify-content-center mb-0">
                                                {getMasterSignature(report.formMasterName) && (
                                                    <img src={getMasterSignature(report.formMasterName)} alt="Sign" style={{ maxHeight: '35px' }} />
                                                )}
                                            </div>
                                            <div className="signature-line mx-1 pt-1">
                                                <p className="mb-0 fw-bold" style={{ fontSize: '0.72rem', color: '#1a1a1a' }}>FORM MASTER</p>
                                                <small className="text-dark" style={{ fontSize: '0.68rem', color: '#333' }}>{report.formMasterName || '________________'}</small>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Actions Footer */}
                            <div className="report-footer-actions no-print d-flex flex-wrap justify-content-center gap-3 mt-auto">
                                <button className="btn btn-success fw-bold px-4 rounded-pill d-flex align-items-center gap-2" onClick={() => handleSendIndividual(report, 'whatsapp')}>
                                    <MessageSquare size={18}/> WhatsApp Parent
                                </button>
                                <button className="btn btn-primary fw-bold px-4 rounded-pill d-flex align-items-center gap-2" onClick={() => handleSendIndividual(report, 'email')} disabled={actionLoading}>
                                    {actionLoading ? <Loader2 className="spin" size={18} /> : <Mail size={18}/>} Email Parent
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default ReportCard;