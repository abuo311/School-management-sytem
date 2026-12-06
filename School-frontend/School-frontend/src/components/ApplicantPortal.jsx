import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CreditCard, Download, FileText, LogOut, ShieldCheck } from 'lucide-react';
import jsPDF from 'jspdf';
import API from '../services/api';
import { requestWithTransientRetry } from '../services/requestWithTransientRetry';
import PoweredBy from './PoweredBy';
import '../styles/Admissions.css';

const initialApplication = {
    studentName: '',
    gender: '',
    profilePhoto: '',
    dateOfBirth: '',
    classApplyingFor: '',
    previousSchool: '',
    guardianName: '',
    guardianPhone: '',
    guardianRelationship: '',
    notes: ''
};

const downloadApplicationLetter = (application, school, isAdmissionLetter = false) => {
    const pdf = new jsPDF();
    const pageWidth = pdf.internal.pageSize.getWidth();
    const schoolName = school?.schoolName || 'School';
    const logo = school?.logoUrl?.startsWith('data:image/') ? school.logoUrl : null;
    const applicantPhoto = application.profilePhoto;
    const issueDate = isAdmissionLetter
        ? application.enrolledAt || new Date().toISOString()
        : application.paidAt;

    pdf.setFillColor(27, 83, 61);
    pdf.rect(0, 0, pageWidth, 7, 'F');
    pdf.setFillColor(205, 166, 75);
    pdf.rect(20, 7, pageWidth - 40, 1, 'F');

    if (logo) {
        const logoFormat = logo.startsWith('data:image/png;') ? 'PNG' : 'JPEG';
        pdf.addImage(logo, logoFormat, 20, 15, 25, 25);
    }

    const textX = logo ? 52 : 20;
    const photoSpace = applicantPhoto ? 38 : 0;
    const headerTextWidth = pageWidth - textX - 20 - photoSpace;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(17);
    const schoolNameLines = pdf.splitTextToSize(schoolName, headerTextWidth);
    pdf.text(schoolNameLines, textX, 22);

    let headerY = 22 + schoolNameLines.length * 7;
    if (school?.motto) {
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(9);
        const mottoLines = pdf.splitTextToSize(String(school.motto), headerTextWidth);
        pdf.text(mottoLines, textX, headerY);
        headerY += mottoLines.length * 4;
    }

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    const contactDetails = [school?.address, school?.phone, school?.email].filter(Boolean).join(' | ');
    if (contactDetails) {
        const contactLines = pdf.splitTextToSize(contactDetails, headerTextWidth);
        pdf.text(contactLines, textX, headerY);
        headerY += contactLines.length * 4;
    }

    if (applicantPhoto) {
        const format = applicantPhoto.startsWith('data:image/png;') ? 'PNG' : 'JPEG';
        pdf.addImage(applicantPhoto, format, pageWidth - 48, 15, 28, 32);
    }

    pdf.setDrawColor(31, 83, 61);
    const headerBottom = Math.max(51, headerY + 5, applicantPhoto ? 50 : 0);
    pdf.setLineWidth(0.7);
    pdf.line(20, headerBottom, pageWidth - 20, headerBottom);
    pdf.setDrawColor(205, 166, 75);
    pdf.setLineWidth(0.35);
    pdf.line(20, headerBottom + 1.5, pageWidth - 20, headerBottom + 1.5);

    const titleY = headerBottom + 14;
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(27, 83, 61);
    pdf.setFontSize(15);
    pdf.text(isAdmissionLetter ? 'ADMISSION LETTER' : 'APPLICATION ACKNOWLEDGEMENT', pageWidth / 2, titleY, { align: 'center' });
    pdf.setTextColor(0, 0, 0);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    pdf.text(`Date: ${new Date(issueDate).toLocaleDateString()}`, 20, titleY + 15);
    pdf.text(`Application reference: ${application.applicationReference}`, 20, titleY + 23);

    let y = titleY + 41;
    const addParagraph = text => {
        const lines = pdf.splitTextToSize(text, pageWidth - 40);
        pdf.text(lines, 20, y);
        y += lines.length * 7 + 7;
    };

    addParagraph(`Dear ${application.guardianName},`);
    if (isAdmissionLetter) {
        addParagraph(`We are pleased to confirm that ${application.studentName} has been admitted to ${schoolName} and enrolled in ${application.classApplyingFor}.`);
        addParagraph(`The learner's admission number is ${application.studentAdmissionNumber}. Please quote this number in future communication with the school.`);
    } else {
        addParagraph(`This letter acknowledges receipt of the application for ${application.studentName} seeking admission to ${application.classApplyingFor}. The application fee has been confirmed and the application is now with the school for review.`);
    }
    if (school?.academicYear) addParagraph(`Academic year: ${school.academicYear}${school.currentTerm ? ` · ${school.currentTerm}` : ''}.`);
    addParagraph(`Thank you for choosing ${schoolName}. Please contact the school if you need further information.`);
    y += 7;
    pdf.setFont('helvetica', 'bold');
    pdf.text('Yours faithfully,', 20, y);
    y += 14;
    pdf.setFont('helvetica', 'normal');
    pdf.text(school?.headMasterName || 'Head of School', 20, y);
    pdf.text('Head of School', 20, y + 6);

    const safeName = application.studentName.replace(/[^a-z0-9]+/gi, '_');
    pdf.save(`${isAdmissionLetter ? 'Admission' : 'Application'}_Letter_${safeName}.pdf`);
};

const ApplicantPortal = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const paymentReference = searchParams.get('reference');
    const [school, setSchool] = useState(null);
    const [schoolWarning, setSchoolWarning] = useState('');
    const [applications, setApplications] = useState([]);
    const [selectedApplicationId, setSelectedApplicationId] = useState(null);
    const [isNewApplication, setIsNewApplication] = useState(false);
    const [form, setForm] = useState(initialApplication);
    const [loading, setLoading] = useState(true);
    const [portalLoadAttempt, setPortalLoadAttempt] = useState(0);
    const [portalLoadAuthError, setPortalLoadAuthError] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [paymentMessage, setPaymentMessage] = useState('');
    const application = applications.find(item => item.id === selectedApplicationId) || applications[0] || null;

    useEffect(() => {
        let mounted = true;
        const loadPortal = async () => {
            setLoading(true);
            setError('');
            setPortalLoadAuthError(false);
            try {
                const requests = [
                    requestWithTransientRetry(() => API.get('/admissions/applications/mine/all')),
                    API.get('/admissions/school-info', { params: { _: Date.now() } }).catch(() => {
                        if (mounted) setSchoolWarning('School class and fee details are temporarily unavailable. The current fee will be shown before checkout.');
                        return { data: null };
                    })
                ];
                const [applicationResponse, schoolResponse] = await Promise.all(requests);
                if (!mounted) return;
                const loadedApplications = Array.isArray(applicationResponse.data) ? applicationResponse.data : [];
                setApplications(loadedApplications);
                if (schoolResponse.data) setSchoolWarning('');
                const selectedApplication = paymentReference
                    ? loadedApplications.find(item => item.paymentReference === paymentReference)
                    : loadedApplications[0];
                setSelectedApplicationId(selectedApplication?.id ?? loadedApplications[0]?.id ?? null);
                setIsNewApplication(loadedApplications.length === 0);
                setSchool(schoolResponse.data);
                if (paymentReference) {
                    try {
                        const verification = await API.post('/admissions/applications/verify', { reference: paymentReference });
                        if (verification.data?.verified) {
                            setPaymentMessage('Payment confirmed. Your application has been submitted to the school.');
                        } else {
                            setPaymentMessage('Payment has not been confirmed yet. You can retry checkout below.');
                        }
                    } catch (verificationError) {
                        setPaymentMessage(verificationError.response?.data?.message || 'Payment verification is unavailable. Please retry shortly.');
                    }
                    const refreshedResponse = await API.get('/admissions/applications/mine/all');
                    if (mounted) {
                        const refreshedApplications = Array.isArray(refreshedResponse.data) ? refreshedResponse.data : [];
                        setApplications(refreshedApplications);
                        const refreshedSelection = refreshedApplications.find(item => item.paymentReference === paymentReference)
                            || refreshedApplications[0];
                        setSelectedApplicationId(refreshedSelection?.id ?? null);
                        setIsNewApplication(refreshedApplications.length === 0);
                    }
                    navigate('/apply', { replace: true });
                }
            } catch (loadError) {
                if (mounted) {
                    const authError = loadError.response?.status === 401 || loadError.response?.status === 403;
                    setPortalLoadAuthError(authError);
                    setError(authError
                        ? 'Your sign-in session is no longer valid. Sign in again to continue.'
                        : loadError.response?.data?.message || 'We could not load the application portal. Check your connection and try again.');
                }
            } finally {
                if (mounted) setLoading(false);
            }
        };
        loadPortal();
        return () => { mounted = false; };
    }, [navigate, paymentReference, portalLoadAttempt]);

    useEffect(() => {
        let mounted = true;
        const refreshSchoolInfo = async () => {
            try {
                const response = await API.get('/admissions/school-info', { params: { _: Date.now() } });
                if (mounted) {
                    setSchool(response.data);
                    setSchoolWarning('');
                }
            } catch {
                if (mounted) setSchoolWarning('School class and fee details are temporarily unavailable. The current fee will be shown before checkout.');
            }
        };

        window.addEventListener('focus', refreshSchoolInfo);
        return () => {
            mounted = false;
            window.removeEventListener('focus', refreshSchoolInfo);
        };
    }, []);

    const logout = () => {
        sessionStorage.clear();
        navigate('/admissions', { replace: true });
    };

    const startPayment = async (applicationId) => {
        setBusy(true);
        setError('');
        try {
            const response = await API.post(`/admissions/applications/${applicationId}/checkout`);
            window.location.assign(response.data.authorizationUrl);
        } catch (paymentError) {
            setError(paymentError.response?.data?.message || 'Could not start Paystack checkout. Please try again.');
            setBusy(false);
        }
    };

    const submitApplication = async (event) => {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
            const response = await API.post('/admissions/applications', form);
            setApplications(items => [response.data, ...items.filter(item => item.id !== response.data.id)]);
            setSelectedApplicationId(response.data.id);
            setIsNewApplication(false);
            await startPayment(response.data.id);
        } catch (submitError) {
            setError(submitError.response?.data?.message || 'Your application could not be saved. Please review the form and try again.');
            setBusy(false);
        }
    };

    const handleProfilePhotoChange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!['image/jpeg', 'image/png'].includes(file.type)) {
            setError('Choose a JPEG or PNG profile photo.');
            event.target.value = '';
            return;
        }
        if (file.size > 2 * 1024 * 1024) {
            setError('Profile photo must be no larger than 2 MB.');
            event.target.value = '';
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            setForm(current => ({ ...current, profilePhoto: String(reader.result || '') }));
            setError('');
        };
        reader.onerror = () => setError('The profile photo could not be read. Please choose another image.');
        reader.readAsDataURL(file);
    };

    const statusText = application?.status?.replaceAll('_', ' ').toLowerCase();
    const feeAmount = application?.applicationFee ?? school?.applicationFee;
    const fee = feeAmount == null
        ? null
        : Number(feeAmount).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const currentSchoolFee = school?.applicationFee == null
        ? null
        : Number(school.applicationFee).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    return (
        <main className="applicant-portal">
            {school?.applicationBackgroundUrl && (
                <div
                    className="applicant-portal-background"
                    style={{ backgroundImage: `url("${school.applicationBackgroundUrl}")` }}
                    aria-hidden="true"
                />
            )}
            <header className="applicant-portal-header">
                <Link to="/admissions" className="applicant-back">
                    {school?.logoUrl && (
                        <img
                            className="applicant-school-logo"
                            src={school.logoUrl}
                            alt={`${school?.schoolName || 'School'} logo`}
                        />
                    )}
                    <span><ArrowLeft size={17} /> School information</span>
                </Link>
                <div className="applicant-identity">
                    <span>{sessionStorage.getItem('fullName') || sessionStorage.getItem('userName')}</span>
                    <button type="button" onClick={logout} aria-label="Sign out"><LogOut size={17} /></button>
                </div>
            </header>

            <section className="applicant-content">
                <div className={`applicant-heading${school?.applicationBackgroundUrl ? ' has-background-panel' : ''}`}>
                    <span className="admissions-eyebrow">Applicant portal</span>
                    <h1>{school?.schoolName || 'School'} application</h1>
                    <p>Complete the details below. We will submit your application after the application fee payment is confirmed.</p>
                </div>

                {error && (
                    <div className="alert alert-danger d-flex flex-wrap align-items-center justify-content-between gap-2" role="alert">
                        <span>{error}</span>
                        {portalLoadAuthError
                            ? <Link className="btn btn-sm btn-outline-danger" to="/login">Sign in again</Link>
                            : <button type="button" className="btn btn-sm btn-outline-danger" onClick={() => setPortalLoadAttempt(attempt => attempt + 1)}>Retry</button>}
                    </div>
                )}
                {schoolWarning && <div className="alert alert-warning" role="alert">{schoolWarning}</div>}
                {paymentMessage && <div className={`alert ${application?.status !== 'PENDING_PAYMENT' ? 'alert-success' : 'alert-warning'}`} role="status">{paymentMessage}</div>}
                {loading && (
                    <div className="applicant-loading" role="status">
                        <span className="spinner-border" aria-hidden="true" />
                        <span>Opening your applicant portal…</span>
                    </div>
                )}
                {application?.paidAt && (
                    <div className="d-flex flex-wrap gap-2 mb-3">
                        <button type="button" className="btn btn-outline-primary" onClick={() => downloadApplicationLetter(application, school)}>
                            <FileText size={16} className="me-2" />Download application letter <Download size={15} className="ms-1" />
                        </button>
                        {application.status === 'ENROLLED' && (
                            <button type="button" className="btn btn-success" onClick={() => downloadApplicationLetter(application, school, true)}>
                                <FileText size={16} className="me-2" />Download admission letter <Download size={15} className="ms-1" />
                            </button>
                        )}
                    </div>
                )}

                {applications.length > 1 && (
                    <div className="d-flex flex-wrap gap-2 mb-3" aria-label="Your ward applications">
                        {applications.map(item => (
                            <button
                                key={item.id}
                                type="button"
                                className={`btn btn-sm ${application?.id === item.id && !isNewApplication ? 'btn-primary' : 'btn-outline-primary'}`}
                                onClick={() => {
                                    setSelectedApplicationId(item.id);
                                    setIsNewApplication(false);
                                }}
                            >
                                {item.studentName} · {item.status.replaceAll('_', ' ')}
                            </button>
                        ))}
                    </div>
                )}

                {!loading && !error && !isNewApplication && application?.status === 'ENROLLED' ? (
                    <article className="application-status-card">
                        <div className="application-status-icon"><CheckCircle2 size={28} /></div>
                        <span className="admissions-eyebrow">Application {application.applicationReference}</span>
                        <h2>{application.studentName} is enrolled.</h2>
                        <p><strong>Admission number:</strong> {application.studentAdmissionNumber}</p>
                        <p className="text-muted">Enrollment is confirmed. The school team will contact the parent or guardian if a notification could not be delivered.</p>
                        <div className="application-status-badge">ENROLLED</div>
                        <button type="button" className="btn btn-outline-dark mt-3" onClick={() => setIsNewApplication(true)}>Apply for another ward</button>
                    </article>
                ) : !loading && !error && !isNewApplication && application?.status === 'EXAM_PASSED' ? (
                    <article className="application-status-card">
                        <div className="application-status-icon"><CheckCircle2 size={28} /></div>
                        <span className="admissions-eyebrow">Application {application.applicationReference}</span>
                        <h2>{application.studentName} passed the entrance exam.</h2>
                        <p className="text-muted">The school team will confirm enrollment and send a notification to the parent or guardian.</p>
                        <div className="application-status-badge">AWAITING ENROLLMENT</div>
                        <button type="button" className="btn btn-outline-dark mt-3" onClick={() => setIsNewApplication(true)}>Apply for another ward</button>
                    </article>
                ) : !loading && !error && !isNewApplication && application?.status === 'EXAM_FAILED' ? (
                    <article className="application-status-card">
                        <div className="application-status-icon"><ShieldCheck size={26} /></div>
                        <span className="admissions-eyebrow">Application {application.applicationReference}</span>
                        <h2>Entrance exam result recorded.</h2>
                        <p className="text-muted">The school team will contact you about the next steps for {application.studentName}.</p>
                        <div className="application-status-badge">EXAM RESULT RECORDED</div>
                        <button type="button" className="btn btn-outline-dark mt-3" onClick={() => setIsNewApplication(true)}>Apply for another ward</button>
                    </article>
                ) : !loading && !error && !isNewApplication && application && application.status !== 'PENDING_PAYMENT' ? (
                    <article className="application-status-card">
                        <div className="application-status-icon"><CheckCircle2 size={28} /></div>
                        <span className="admissions-eyebrow">Application {application.applicationReference}</span>
                        <h2>Your application is {statusText}.</h2>
                        <p><strong>{application.studentName}</strong> · {application.classApplyingFor}</p>
                        <p className="text-muted">We have received the application fee and your details. The school team will review your application and contact you.</p>
                        <div className="application-status-badge">{application.status.replaceAll('_', ' ')}</div>
                        <button type="button" className="btn btn-outline-dark mt-3" onClick={() => setIsNewApplication(true)}>Apply for another ward</button>
                    </article>
                ) : !loading && !error && !isNewApplication && application ? (
                    <article className="application-status-card pending">
                        <div className="application-status-icon"><CreditCard size={26} /></div>
                        <span className="admissions-eyebrow">Application {application.applicationReference}</span>
                        <h2>Complete your application payment.</h2>
                        <p><strong>{application.studentName}</strong> · {application.classApplyingFor}</p>
                        <p className="text-muted">Your application will be submitted once Paystack confirms payment of {application.currency} {fee ?? 'the saved application fee'}.</p>
                        <button type="button" className="btn btn-dark admissions-submit" onClick={() => startPayment(application.id)} disabled={busy}>
                            {busy ? <span className="spinner-border spinner-border-sm me-2" /> : <>Pay {fee ? `${application.currency} ${fee} securely` : 'application fee securely'} <CreditCard size={17} className="ms-2" /></>}
                        </button>
                        <button type="button" className="btn btn-outline-dark mt-3" onClick={() => setIsNewApplication(true)}>Apply for another ward</button>
                    </article>
                ) : !loading && !error ? (
                    <>
                    {application && <button type="button" className="btn btn-outline-secondary mb-3" onClick={() => setIsNewApplication(false)}>Back to this application</button>}
                    <form className="applicant-form-card admissions-form" onSubmit={submitApplication}>
                        <div className="applicant-form-section">
                            <span className="applicant-step">01</span>
                            <div><h2>Learner details</h2><p>Tell us about the learner seeking admission.</p></div>
                        </div>
                        <div className="admissions-form-row">
                            <label>Learner's full name<input className="form-control" value={form.studentName} onChange={event => setForm({ ...form, studentName: event.target.value })} required maxLength={120} /></label>
                            <label>Date of birth<input className="form-control" type="date" value={form.dateOfBirth} onChange={event => setForm({ ...form, dateOfBirth: event.target.value })} required max={new Date().toISOString().slice(0, 10)} /></label>
                        </div>
                        <label>Gender
                            <select className="form-select" value={form.gender} onChange={event => setForm({ ...form, gender: event.target.value })} required>
                                <option value="">Select gender</option>
                                <option value="MALE">Male</option>
                                <option value="FEMALE">Female</option>
                                <option value="OTHER">Other</option>
                                <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                            </select>
                        </label>
                        <label>Profile picture <span className="text-muted">(optional, JPEG or PNG, up to 2 MB)</span>
                            <input className="form-control" type="file" accept="image/jpeg,image/png" onChange={handleProfilePhotoChange} />
                        </label>
                        {form.profilePhoto && (
                            <div className="d-flex align-items-center gap-3">
                                <img src={form.profilePhoto} alt="Learner profile preview" style={{ width: 88, height: 104, objectFit: 'cover', borderRadius: 8 }} />
                                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setForm(current => ({ ...current, profilePhoto: '' }))}>Remove photo</button>
                            </div>
                        )}
                        <div className="admissions-form-row">
                            <label>Class applying for
                                {school?.classes?.length ? (
                                    <select className="form-select" value={form.classApplyingFor} onChange={event => setForm({ ...form, classApplyingFor: event.target.value })} required>
                                        <option value="">Select a class</option>
                                        {school.classes.map(className => <option key={className} value={className}>{className}</option>)}
                                    </select>
                                ) : (
                                    <input className="form-control" value={form.classApplyingFor} onChange={event => setForm({ ...form, classApplyingFor: event.target.value })} required maxLength={100} />
                                )}
                            </label>
                            <label>Previous school <span className="text-muted">(optional)</span><input className="form-control" value={form.previousSchool} onChange={event => setForm({ ...form, previousSchool: event.target.value })} maxLength={150} /></label>
                        </div>

                        <div className="applicant-form-section mt-4">
                            <span className="applicant-step">02</span>
                            <div><h2>Parent or guardian</h2><p>We will use these details to contact you about the application.</p></div>
                        </div>
                        <div className="admissions-form-row">
                            <label>Parent or guardian name<input className="form-control" value={form.guardianName} onChange={event => setForm({ ...form, guardianName: event.target.value })} required maxLength={120} /></label>
                            <label>Phone number<input className="form-control" type="tel" value={form.guardianPhone} onChange={event => setForm({ ...form, guardianPhone: event.target.value })} required maxLength={40} /></label>
                        </div>
                        <label>Relationship to learner<input className="form-control" value={form.guardianRelationship} onChange={event => setForm({ ...form, guardianRelationship: event.target.value })} placeholder="e.g. Parent, guardian" required maxLength={60} /></label>
                        <label>Additional information <span className="text-muted">(optional)</span><textarea className="form-control" rows="3" value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} maxLength={1000} /></label>

                        <div className="applicant-payment-note"><ShieldCheck size={19} /><span>Application fee: <strong>{currentSchoolFee ? `${school.currency} ${currentSchoolFee}` : 'loading from school settings'}</strong>. The exact fee will be shown before Paystack checkout.</span></div>
                        <button type="submit" className="btn btn-dark admissions-submit" disabled={busy || loading}>
                            {busy ? <span className="spinner-border spinner-border-sm me-2" /> : <>Save application and continue to payment <CreditCard size={17} className="ms-2" /></>}
                        </button>
                    </form>
                    </>
                ) : null}
            </section>
            <footer className="admissions-footer">
                <span>© {new Date().getFullYear()} {school?.schoolName || 'School'}</span>
                <Link to="/admissions">Public school information</Link>
                <PoweredBy />
            </footer>
        </main>
    );
};

export default ApplicantPortal;
