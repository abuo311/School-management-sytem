import React, { useEffect, useState } from 'react';
import { ClipboardList, Mail, MessageSquareText, RefreshCw } from 'lucide-react';
import API from '../services/api';

const AdmissionsAdmin = () => {
    const [activeTab, setActiveTab] = useState('applications');
    const [applications, setApplications] = useState([]);
    const [enquiries, setEnquiries] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [updatingId, setUpdatingId] = useState(null);
    const [examScores, setExamScores] = useState({});

    const loadSubmissions = async () => {
        setLoading(true);
        setError('');
        try {
            const [applicationsResponse, enquiriesResponse] = await Promise.all([
                API.get('/admissions/admin/applications'),
                API.get('/admissions/admin/enquiries')
            ]);
            setApplications(applicationsResponse.data);
            setEnquiries(enquiriesResponse.data);
        } catch (requestError) {
            setError(requestError.response?.data?.message || 'Admissions submissions could not be loaded.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadSubmissions();
    }, []);

    const updateStatus = async (id, status) => {
        setUpdatingId(id);
        setError('');
        try {
            const response = await API.patch(`/admissions/admin/applications/${id}/status`, { status });
            setApplications(items => items.map(item => item.id === id ? response.data : item));
        } catch (requestError) {
            setError(requestError.response?.data?.message || 'Application status could not be updated.');
        } finally {
            setUpdatingId(null);
        }
    };

    const recordExamScore = async (id) => {
        const score = Number(examScores[id]);
        if (!Number.isFinite(score) || score < 0 || score > 100) {
            setError('Enter an entrance exam score from 0 to 100.');
            return;
        }
        setUpdatingId(id);
        setError('');
        try {
            const response = await API.post(`/admissions/admin/applications/${id}/entrance-exam`, {
                score
            });
            setApplications(items => items.map(item => item.id === id ? response.data : item));
        } catch (requestError) {
            setError(requestError.response?.data?.message || 'Entrance exam score could not be saved.');
        } finally {
            setUpdatingId(null);
        }
    };

    const confirmEnrollment = async (id) => {
        setUpdatingId(id);
        setError('');
        try {
            const response = await API.post(`/admissions/admin/applications/${id}/enroll`);
            setApplications(items => items.map(item => item.id === id ? response.data : item));
        } catch (requestError) {
            setError(requestError.response?.data?.message || 'The learner could not be enrolled.');
        } finally {
            setUpdatingId(null);
        }
    };

    const retryNotifications = async (id) => {
        setUpdatingId(id);
        setError('');
        try {
            const response = await API.post(`/admissions/admin/applications/${id}/enrollment-notifications`);
            setApplications(items => items.map(item => item.id === id ? response.data : item));
        } catch (requestError) {
            setError(requestError.response?.data?.message || 'Enrollment notifications could not be retried.');
        } finally {
            setUpdatingId(null);
        }
    };

    const formatDate = (date) => date ? new Date(date).toLocaleDateString() : '—';

    return (
        <section className="container-fluid p-3 p-md-4">
            <header className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
                <div>
                    <p className="text-uppercase small fw-bold text-primary mb-1">Admissions</p>
                    <h1 className="h3 fw-bold mb-1">Applications & enquiries</h1>
                    <p className="text-muted mb-0">Review online applications and respond to prospective families.</p>
                </div>
                <button className="btn btn-outline-secondary" type="button" onClick={loadSubmissions} disabled={loading}>
                    <RefreshCw size={16} className={`me-2 ${loading ? 'spin' : ''}`} />Refresh
                </button>
            </header>

            {error && <div className="alert alert-danger" role="alert">{error}</div>}
            <div className="btn-group mb-4" role="group" aria-label="Admissions submissions">
                <button type="button" className={`btn ${activeTab === 'applications' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setActiveTab('applications')}>
                    <ClipboardList size={16} className="me-2" />Applications <span className="badge text-bg-light ms-1">{applications.length}</span>
                </button>
                <button type="button" className={`btn ${activeTab === 'enquiries' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setActiveTab('enquiries')}>
                    <MessageSquareText size={16} className="me-2" />Enquiries <span className="badge text-bg-light ms-1">{enquiries.length}</span>
                </button>
            </div>

            {loading ? (
                <div className="text-center text-muted py-5"><span className="spinner-border spinner-border-sm me-2" />Loading submissions…</div>
            ) : activeTab === 'applications' ? (
                applications.length === 0 ? (
                    <div className="card border-0 shadow-sm rounded-4 p-5 text-center text-muted">No applications have been received yet.</div>
                ) : (
                    <div className="row g-3">
                        {applications.map(application => (
                            <div className="col-12" key={application.id}>
                                <article className="card border-0 shadow-sm rounded-4 p-3 p-md-4">
                                    <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
                                        <div>
                                            <span className="badge text-bg-light border mb-2">{application.applicationReference}</span>
                                            <h2 className="h5 fw-bold mb-1">{application.studentName}</h2>
                                            <p className="text-muted small mb-0">{application.classApplyingFor} · Born {formatDate(application.dateOfBirth)} · Applied {formatDate(application.createdAt)}</p>
                                        </div>
                                        <div className="text-md-end">
                                            <span className={`badge ${['SUBMITTED', 'EXAM_PASSED', 'ENROLLED'].includes(application.status) ? 'text-bg-success' : application.status === 'PENDING_PAYMENT' ? 'text-bg-warning' : application.status === 'EXAM_FAILED' || application.status === 'DECLINED' ? 'text-bg-danger' : 'text-bg-secondary'}`}>
                                                {application.status.replaceAll('_', ' ')}
                                            </span>
                                            <div className="small text-muted mt-2">{application.currency} {Number(application.applicationFee).toLocaleString()} {application.paidAt ? `· Paid ${formatDate(application.paidAt)}` : ''}</div>
                                        </div>
                                    </div>
                                    <hr />
                                    <div className="row g-3 small">
                                        <div className="col-md-4"><span className="text-muted d-block">Applicant account</span><a href={`mailto:${application.applicantEmail}`}>{application.applicantEmail}</a></div>
                                        <div className="col-md-4"><span className="text-muted d-block">Parent / guardian</span>{application.guardianName} · {application.guardianRelationship}</div>
                                        <div className="col-md-4"><span className="text-muted d-block">Phone</span><a href={`tel:${application.guardianPhone}`}>{application.guardianPhone}</a></div>
                                        <div className="col-md-6"><span className="text-muted d-block">Previous school</span>{application.previousSchool || 'Not provided'}</div>
                                        {application.notes && <div className="col-12"><span className="text-muted d-block">Additional information</span>{application.notes}</div>}
                                    </div>
                                    {['SUBMITTED', 'REVIEWED'].includes(application.status) && (
                                        <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
                                            <span className="small text-muted me-1">Review status</span>
                                            <select className="form-select form-select-sm" style={{ maxWidth: 180 }} value={application.status} disabled={updatingId === application.id} onChange={event => updateStatus(application.id, event.target.value)}>
                                                <option value="SUBMITTED" disabled>Submitted</option>
                                                <option value="REVIEWED">Reviewed</option>
                                                <option value="DECLINED">Declined</option>
                                            </select>
                                            {updatingId === application.id && <span className="spinner-border spinner-border-sm" role="status" />}
                                        </div>
                                    )}
                                    {['SUBMITTED', 'REVIEWED'].includes(application.status) && (
                                        <div className="d-flex flex-wrap align-items-end gap-2 mt-3">
                                            <label className="small">Entrance exam score (%)
                                                <input
                                                    className="form-control form-control-sm mt-1"
                                                    type="number"
                                                    min="0"
                                                    max="100"
                                                    step="0.01"
                                                    value={examScores[application.id] ?? ''}
                                                    onChange={event => setExamScores(scores => ({ ...scores, [application.id]: event.target.value }))}
                                                    disabled={updatingId === application.id}
                                                />
                                            </label>
                                            <button className="btn btn-sm btn-outline-primary" type="button" onClick={() => recordExamScore(application.id)} disabled={updatingId === application.id || examScores[application.id] === undefined || examScores[application.id] === ''}>
                                                Record score (pass mark: 50%)
                                            </button>
                                        </div>
                                    )}
                                    {['EXAM_PASSED', 'EXAM_FAILED'].includes(application.status) && (
                                        <div className="mt-3">
                                            <p className="small mb-2">
                                                Entrance exam: <strong>{application.entranceExamScore}%</strong>
                                                {' · '}{application.status === 'EXAM_PASSED' ? 'Passed (50% or above)' : 'Did not meet the 50% pass mark'}
                                            </p>
                                            {application.status === 'EXAM_PASSED' && (
                                                <button className="btn btn-sm btn-success" type="button" onClick={() => confirmEnrollment(application.id)} disabled={updatingId === application.id}>
                                                    Confirm enrollment
                                                </button>
                                            )}
                                            {updatingId === application.id && <span className="spinner-border spinner-border-sm ms-2" role="status" />}
                                        </div>
                                    )}
                                    {application.status === 'ENROLLED' && (
                                        <div className="mt-3">
                                            <p className="small mb-2">Enrolled · admission number <strong>{application.studentAdmissionNumber}</strong></p>
                                            <p className="small text-muted mb-2">
                                                Email: {application.emailNotificationStatus} · SMS: {application.smsNotificationStatus}
                                            </p>
                                            {(application.emailNotificationStatus !== 'SENT' || application.smsNotificationStatus !== 'SENT') && (
                                                <button className="btn btn-sm btn-outline-primary" type="button" onClick={() => retryNotifications(application.id)} disabled={updatingId === application.id}>
                                                    Retry failed notifications
                                                </button>
                                            )}
                                            {updatingId === application.id && <span className="spinner-border spinner-border-sm ms-2" role="status" />}
                                        </div>
                                    )}
                                </article>
                            </div>
                        ))}
                    </div>
                )
            ) : enquiries.length === 0 ? (
                <div className="card border-0 shadow-sm rounded-4 p-5 text-center text-muted">No enquiries have been received yet.</div>
            ) : (
                <div className="row g-3">
                    {enquiries.map(enquiry => (
                        <div className="col-12 col-xl-6" key={enquiry.id}>
                            <article className="card h-100 border-0 shadow-sm rounded-4 p-3 p-md-4">
                                <div className="d-flex justify-content-between align-items-start gap-3">
                                    <div><span className="badge text-bg-light border mb-2">{enquiry.status}</span><h2 className="h5 fw-bold mb-1">{enquiry.subject}</h2></div>
                                    <span className="small text-muted text-nowrap">{formatDate(enquiry.createdAt)}</span>
                                </div>
                                <p className="mb-3">{enquiry.message}</p>
                                <div className="small text-muted mt-auto">
                                    <strong className="text-dark">{enquiry.name}</strong>
                                    <span className="mx-2">·</span><a href={`mailto:${enquiry.email}`}><Mail size={14} className="me-1" />{enquiry.email}</a>
                                    {enquiry.phone && <span className="ms-2">· <a href={`tel:${enquiry.phone}`}>{enquiry.phone}</a></span>}
                                </div>
                            </article>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
};

export default AdmissionsAdmin;
