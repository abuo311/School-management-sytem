import React, { useEffect, useMemo, useState } from 'react';
import { Archive, ClipboardList, CreditCard, Edit, Mail, MessageSquareText, RefreshCw, RotateCcw, Save, Search, X } from 'lucide-react';
import API from '../services/api';

const applicationStatuses = [
    'PENDING_PAYMENT',
    'SUBMITTED',
    'REVIEWED',
    'DECLINED',
    'EXAM_PASSED',
    'EXAM_FAILED',
    'ENROLLED'
];

const matchesSearch = (values, query) => {
    const search = query.trim().toLocaleLowerCase();
    return !search || values.some(value => String(value ?? '').toLocaleLowerCase().includes(search));
};

const dateValue = value => {
    const timestamp = value ? new Date(value).getTime() : 0;
    return Number.isNaN(timestamp) ? 0 : timestamp;
};

const AdmissionsAdmin = () => {
    const [activeTab, setActiveTab] = useState('applications');
    const [applications, setApplications] = useState([]);
    const [enquiries, setEnquiries] = useState([]);
    const [applicationSearch, setApplicationSearch] = useState('');
    const [applicationStatusFilter, setApplicationStatusFilter] = useState('ALL');
    const [applicationSort, setApplicationSort] = useState('newest');
    const [enquirySearch, setEnquirySearch] = useState('');
    const [enquiryStatusFilter, setEnquiryStatusFilter] = useState('ALL');
    const [enquirySort, setEnquirySort] = useState('newest');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [updatingId, setUpdatingId] = useState(null);
    const [examScores, setExamScores] = useState({});
    const [showArchived, setShowArchived] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [editForm, setEditForm] = useState(null);

    const loadSubmissions = async (includeArchived = showArchived) => {
        setLoading(true);
        setError('');
        try {
            const [applicationsResponse, enquiriesResponse] = await Promise.all([
                API.get('/admissions/admin/applications', { params: { archived: includeArchived } }),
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

    const startEditing = application => {
        setEditingId(application.id);
        setEditForm({
            studentName: application.studentName,
            gender: application.gender || '',
            profilePhoto: application.profilePhoto || '',
            dateOfBirth: application.dateOfBirth,
            classApplyingFor: application.classApplyingFor,
            previousSchool: application.previousSchool || '',
            guardianName: application.guardianName,
            guardianPhone: application.guardianPhone,
            guardianRelationship: application.guardianRelationship,
            notes: application.notes || ''
        });
        setError('');
        setNotice('');
    };

    const saveApplicationDetails = async event => {
        event.preventDefault();
        if (editingId == null || !editForm) return;
        setUpdatingId(editingId);
        setError('');
        setNotice('');
        try {
            const response = await API.put(`/admissions/admin/applications/${editingId}`, editForm);
            setApplications(items => items.map(item => item.id === editingId ? response.data : item));
            setEditingId(null);
            setEditForm(null);
            setNotice('Application details updated.');
        } catch (requestError) {
            setError(requestError.response?.data?.message || 'Application details could not be saved.');
        } finally {
            setUpdatingId(null);
        }
    };

    const handleEditPhotoChange = event => {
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
        reader.onload = () => setEditForm(form => ({ ...form, profilePhoto: String(reader.result || '') }));
        reader.onerror = () => setError('The profile photo could not be read. Please choose another image.');
        reader.readAsDataURL(file);
    };

    const verifyPayment = async id => {
        setUpdatingId(id);
        setError('');
        setNotice('');
        try {
            const response = await API.post(`/admissions/admin/applications/${id}/verify-payment`);
            setNotice(response.data?.verified
                ? 'Paystack confirmed the payment. The application is submitted.'
                : 'Paystack has not confirmed this payment yet. No payment status was changed.');
            await loadSubmissions(showArchived);
        } catch (requestError) {
            setError(requestError.response?.data?.message || 'The payment could not be verified with Paystack.');
        } finally {
            setUpdatingId(null);
        }
    };

    const archiveApplication = async application => {
        if (!window.confirm(`Archive ${application.studentName}'s application? It will be hidden from the applicant, retained for records, and can be restored later.`)) return;
        setUpdatingId(application.id);
        setError('');
        setNotice('');
        try {
            await API.delete(`/admissions/admin/applications/${application.id}`);
            setApplications(items => items.filter(item => item.id !== application.id));
            setEditingId(null);
            setEditForm(null);
            setNotice('Application archived. The applicant can submit a new application.');
        } catch (requestError) {
            setError(requestError.response?.data?.message || 'The application could not be archived.');
        } finally {
            setUpdatingId(null);
        }
    };

    const restoreApplication = async id => {
        setUpdatingId(id);
        setError('');
        setNotice('');
        try {
            await API.post(`/admissions/admin/applications/${id}/restore`);
            setApplications(items => items.filter(item => item.id !== id));
            setNotice('Application restored to active applications.');
        } catch (requestError) {
            setError(requestError.response?.data?.message || 'The application could not be restored.');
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

    const filteredApplications = useMemo(() => applications
        .filter(application => applicationStatusFilter === 'ALL' || application.status === applicationStatusFilter)
        .filter(application => matchesSearch([
            application.applicationReference,
            application.studentName,
            application.classApplyingFor,
            application.guardianName,
            application.guardianPhone,
            application.applicantEmail
        ], applicationSearch))
        .sort((left, right) => {
            if (applicationSort === 'oldest') return dateValue(left.createdAt) - dateValue(right.createdAt);
            if (applicationSort === 'learner') return (left.studentName || '').localeCompare(right.studentName || '');
            if (applicationSort === 'status') return (left.status || '').localeCompare(right.status || '');
            return dateValue(right.createdAt) - dateValue(left.createdAt);
        }), [applications, applicationSearch, applicationSort, applicationStatusFilter]);

    const enquiryStatuses = useMemo(() => [...new Set(enquiries.map(enquiry => enquiry.status).filter(Boolean))].sort(),
        [enquiries]);

    const filteredEnquiries = useMemo(() => enquiries
        .filter(enquiry => enquiryStatusFilter === 'ALL' || enquiry.status === enquiryStatusFilter)
        .filter(enquiry => matchesSearch([
            enquiry.name,
            enquiry.email,
            enquiry.phone,
            enquiry.subject,
            enquiry.message
        ], enquirySearch))
        .sort((left, right) => {
            if (enquirySort === 'oldest') return dateValue(left.createdAt) - dateValue(right.createdAt);
            if (enquirySort === 'name') return (left.name || '').localeCompare(right.name || '');
            return dateValue(right.createdAt) - dateValue(left.createdAt);
        }), [enquiries, enquirySearch, enquirySort, enquiryStatusFilter]);

    const applicationSummary = [
        { label: 'Awaiting payment', count: applications.filter(item => item.status === 'PENDING_PAYMENT').length },
        { label: 'Needs review', count: applications.filter(item => ['SUBMITTED', 'REVIEWED'].includes(item.status)).length },
        { label: 'Passed exam', count: applications.filter(item => item.status === 'EXAM_PASSED').length },
        { label: 'Enrolled', count: applications.filter(item => item.status === 'ENROLLED').length }
    ];

    return (
        <section className="container-fluid p-3 p-md-4">
            <header className="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
                <div>
                    <p className="text-uppercase small fw-bold text-primary mb-1">Admissions</p>
                    <h1 className="h3 fw-bold mb-1">Applications & enquiries</h1>
                    <p className="text-muted mb-0">Review online applications and respond to prospective families.</p>
                </div>
                <div className="d-flex flex-wrap gap-2">
                    <button
                        className="btn btn-outline-secondary"
                        type="button"
                        onClick={() => {
                            const nextArchivedView = !showArchived;
                            setShowArchived(nextArchivedView);
                            setEditingId(null);
                            setEditForm(null);
                            loadSubmissions(nextArchivedView);
                        }}
                        disabled={loading}
                    >
                        {showArchived ? 'Show active applications' : 'Show archived applications'}
                    </button>
                    <button className="btn btn-outline-secondary" type="button" onClick={() => loadSubmissions()} disabled={loading}>
                        <RefreshCw size={16} className={`me-2 ${loading ? 'spin' : ''}`} />Refresh
                    </button>
                </div>
            </header>

            {error && <div className="alert alert-danger" role="alert">{error}</div>}
            {notice && <div className="alert alert-success" role="status">{notice}</div>}
            <div className="btn-group mb-4" role="group" aria-label="Admissions submissions">
                <button type="button" className={`btn ${activeTab === 'applications' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setActiveTab('applications')}>
                    <ClipboardList size={16} className="me-2" />Applications <span className="badge text-bg-light ms-1">{applications.length}</span>
                </button>
                <button type="button" className={`btn ${activeTab === 'enquiries' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setActiveTab('enquiries')}>
                    <MessageSquareText size={16} className="me-2" />Enquiries <span className="badge text-bg-light ms-1">{enquiries.length}</span>
                </button>
            </div>

            {!loading && activeTab === 'applications' && (
                <>
                    <div className="row g-3 mb-4">
                        {applicationSummary.map(item => (
                            <div className="col-6 col-xl-3" key={item.label}>
                                <article className="card h-100 border-0 shadow-sm rounded-3 p-3">
                                    <span className="small text-muted">{item.label}</span>
                                    <strong className="fs-4">{item.count}</strong>
                                </article>
                            </div>
                        ))}
                    </div>
                    <div className="admissions-admin-filter-card card border-0 bg-light rounded-3 p-3 mb-3">
                        <div className="row g-2 align-items-end">
                            <div className="col-12 col-lg-5">
                                <label className="form-label small fw-semibold" htmlFor="application-search">Search applications</label>
                                <div className="input-group">
                                    <span className="input-group-text"><Search size={16} /></span>
                                    <input
                                        id="application-search"
                                        type="search"
                                        className="form-control"
                                        placeholder="Learner, guardian, email, class or reference"
                                        value={applicationSearch}
                                        onChange={event => setApplicationSearch(event.target.value)}
                                    />
                                </div>
                            </div>
                            <div className="col-6 col-lg-3">
                                <label className="form-label small fw-semibold" htmlFor="application-status-filter">Status</label>
                                <select id="application-status-filter" className="form-select" value={applicationStatusFilter} onChange={event => setApplicationStatusFilter(event.target.value)}>
                                    <option value="ALL">All statuses</option>
                                    {applicationStatuses.map(status => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
                                </select>
                            </div>
                            <div className="col-6 col-lg-3">
                                <label className="form-label small fw-semibold" htmlFor="application-sort">Sort by</label>
                                <select id="application-sort" className="form-select" value={applicationSort} onChange={event => setApplicationSort(event.target.value)}>
                                    <option value="newest">Newest first</option>
                                    <option value="oldest">Oldest first</option>
                                    <option value="learner">Learner name</option>
                                    <option value="status">Status</option>
                                </select>
                            </div>
                            <div className="col-auto ms-auto d-grid">
                                <button type="button" className="btn btn-outline-secondary" aria-label="Clear application filters" onClick={() => {
                                    setApplicationSearch('');
                                    setApplicationStatusFilter('ALL');
                                    setApplicationSort('newest');
                                }}>
                                    <X size={17} className="me-1" />Clear
                                </button>
                            </div>
                        </div>
                    </div>
                    <p className="small text-muted mb-3" aria-live="polite">
                        Showing {filteredApplications.length} of {applications.length} applications
                    </p>
                </>
            )}

            {!loading && activeTab === 'enquiries' && (
                <>
                    <div className="admissions-admin-filter-card card border-0 bg-light rounded-3 p-3 mb-3">
                        <div className="row g-2 align-items-end">
                            <div className="col-12 col-lg-6">
                                <label className="form-label small fw-semibold" htmlFor="enquiry-search">Search enquiries</label>
                                <div className="input-group">
                                    <span className="input-group-text"><Search size={16} /></span>
                                    <input
                                        id="enquiry-search"
                                        type="search"
                                        className="form-control"
                                        placeholder="Name, email, subject or message"
                                        value={enquirySearch}
                                        onChange={event => setEnquirySearch(event.target.value)}
                                    />
                                </div>
                            </div>
                            <div className="col-6 col-lg-3">
                                <label className="form-label small fw-semibold" htmlFor="enquiry-status-filter">Status</label>
                                <select id="enquiry-status-filter" className="form-select" value={enquiryStatusFilter} onChange={event => setEnquiryStatusFilter(event.target.value)}>
                                    <option value="ALL">All statuses</option>
                                    {enquiryStatuses.map(status => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
                                </select>
                            </div>
                            <div className="col-6 col-lg-2">
                                <label className="form-label small fw-semibold" htmlFor="enquiry-sort">Sort by</label>
                                <select id="enquiry-sort" className="form-select" value={enquirySort} onChange={event => setEnquirySort(event.target.value)}>
                                    <option value="newest">Newest first</option>
                                    <option value="oldest">Oldest first</option>
                                    <option value="name">Name</option>
                                </select>
                            </div>
                            <div className="col-auto ms-auto d-grid">
                                <button type="button" className="btn btn-outline-secondary" aria-label="Clear enquiry filters" onClick={() => {
                                    setEnquirySearch('');
                                    setEnquiryStatusFilter('ALL');
                                    setEnquirySort('newest');
                                }}>
                                    <X size={17} className="me-1" />Clear
                                </button>
                            </div>
                        </div>
                    </div>
                    <p className="small text-muted mb-3" aria-live="polite">
                        Showing {filteredEnquiries.length} of {enquiries.length} enquiries
                    </p>
                </>
            )}

            {loading ? (
                <div className="text-center text-muted py-5"><span className="spinner-border spinner-border-sm me-2" />Loading submissions…</div>
            ) : activeTab === 'applications' ? (
                filteredApplications.length === 0 ? (
                    <div className="card border-0 shadow-sm rounded-4 p-5 text-center text-muted">
                        {applications.length === 0
                            ? (showArchived ? 'No archived applications found.' : 'No applications have been received yet.')
                            : 'No applications match your search or filters.'}
                    </div>
                ) : (
                    <div className="row g-3">
                        {filteredApplications.map(application => (
                            <div className="col-12" key={application.id}>
                                <article className="card border-0 shadow-sm rounded-4 p-3 p-md-4">
                                    <div className="d-flex flex-wrap justify-content-between align-items-start gap-3">
                                        <div className="d-flex align-items-center gap-3">
                                            {application.profilePhoto && (
                                                <img
                                                    src={application.profilePhoto}
                                                    alt={`${application.studentName} profile`}
                                                    className="rounded border"
                                                    style={{ width: 76, height: 90, objectFit: 'cover' }}
                                                />
                                            )}
                                            <div>
                                                <span className="badge text-bg-light border mb-2">{application.applicationReference}</span>
                                                {application.archivedAt && <span className="badge text-bg-secondary ms-2 mb-2">ARCHIVED</span>}
                                                <h2 className="h5 fw-bold mb-1">{application.studentName}</h2>
                                                <p className="text-muted small mb-0">{application.classApplyingFor} · Born {formatDate(application.dateOfBirth)} · Applied {formatDate(application.createdAt)}</p>
                                            </div>
                                        </div>
                                        <div className="text-md-end">
                                            <span className={`badge ${['SUBMITTED', 'EXAM_PASSED', 'ENROLLED'].includes(application.status) ? 'text-bg-success' : application.status === 'PENDING_PAYMENT' ? 'text-bg-warning' : application.status === 'EXAM_FAILED' || application.status === 'DECLINED' ? 'text-bg-danger' : 'text-bg-secondary'}`}>
                                                {application.status.replaceAll('_', ' ')}
                                            </span>
                                            <div className="small text-muted mt-2">{application.currency} {Number(application.applicationFee).toLocaleString()} {application.paidAt ? `· Paid ${formatDate(application.paidAt)}` : ''}</div>
                                            {application.archivedAt && <div className="small text-muted mt-1">Archived {formatDate(application.archivedAt)} by {application.archivedBy}</div>}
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
                                    <div className="d-flex flex-wrap gap-2 mt-3">
                                        {application.archivedAt ? (
                                            <button className="btn btn-sm btn-outline-success" type="button" onClick={() => restoreApplication(application.id)} disabled={updatingId === application.id}>
                                                <RotateCcw size={15} className="me-1" />Restore application
                                            </button>
                                        ) : (
                                            <>
                                                {application.status !== 'ENROLLED' && (
                                                    <button className="btn btn-sm btn-outline-primary" type="button" onClick={() => startEditing(application)} disabled={updatingId === application.id}>
                                                        <Edit size={15} className="me-1" />Edit details
                                                    </button>
                                                )}
                                                {application.status === 'PENDING_PAYMENT' && (
                                                    <button
                                                        className="btn btn-sm btn-outline-warning"
                                                        type="button"
                                                        onClick={() => verifyPayment(application.id)}
                                                        disabled={updatingId === application.id || !application.paymentReference}
                                                        title={!application.paymentReference ? 'No Paystack checkout attempt is available to verify.' : undefined}
                                                    >
                                                        <CreditCard size={15} className="me-1" />Verify payment with Paystack
                                                    </button>
                                                )}
                                                {application.status !== 'ENROLLED' && (
                                                    <button className="btn btn-sm btn-outline-danger" type="button" onClick={() => archiveApplication(application)} disabled={updatingId === application.id}>
                                                        <Archive size={15} className="me-1" />Archive
                                                    </button>
                                                )}
                                            </>
                                        )}
                                        {updatingId === application.id && <span className="spinner-border spinner-border-sm align-self-center" role="status" />}
                                    </div>
                                    {editingId === application.id && editForm && (
                                        <form className="border rounded-3 bg-light p-3 mt-3" onSubmit={saveApplicationDetails}>
                                            <h3 className="h6 fw-bold mb-3">Edit application details</h3>
                                            <div className="row g-3">
                                                <div className="col-md-6">
                                                    <label className="form-label small fw-semibold">Learner name
                                                        <input className="form-control form-control-sm" value={editForm.studentName} maxLength={120} required onChange={event => setEditForm({ ...editForm, studentName: event.target.value })} />
                                                    </label>
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label small fw-semibold">Date of birth
                                                        <input className="form-control form-control-sm" type="date" value={editForm.dateOfBirth} required onChange={event => setEditForm({ ...editForm, dateOfBirth: event.target.value })} />
                                                    </label>
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label small fw-semibold">Gender
                                                        <select className="form-select form-select-sm" value={editForm.gender} required onChange={event => setEditForm({ ...editForm, gender: event.target.value })}>
                                                            <option value="">Select gender</option>
                                                            <option value="MALE">Male</option>
                                                            <option value="FEMALE">Female</option>
                                                            <option value="OTHER">Other</option>
                                                            <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                                                        </select>
                                                    </label>
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label small fw-semibold">Class applying for
                                                        <input className="form-control form-control-sm" value={editForm.classApplyingFor} maxLength={100} required disabled={application.entranceExamScore != null} onChange={event => setEditForm({ ...editForm, classApplyingFor: event.target.value })} />
                                                    </label>
                                                    {application.entranceExamScore != null && <span className="form-text">The class cannot be changed after an entrance exam is recorded.</span>}
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label small fw-semibold">Previous school
                                                        <input className="form-control form-control-sm" value={editForm.previousSchool} maxLength={150} onChange={event => setEditForm({ ...editForm, previousSchool: event.target.value })} />
                                                    </label>
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label small fw-semibold">Parent / guardian
                                                        <input className="form-control form-control-sm" value={editForm.guardianName} maxLength={120} required onChange={event => setEditForm({ ...editForm, guardianName: event.target.value })} />
                                                    </label>
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label small fw-semibold">Phone
                                                        <input className="form-control form-control-sm" type="tel" value={editForm.guardianPhone} maxLength={40} required onChange={event => setEditForm({ ...editForm, guardianPhone: event.target.value })} />
                                                    </label>
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label small fw-semibold">Relationship
                                                        <input className="form-control form-control-sm" value={editForm.guardianRelationship} maxLength={60} required onChange={event => setEditForm({ ...editForm, guardianRelationship: event.target.value })} />
                                                    </label>
                                                </div>
                                                <div className="col-md-6">
                                                    <label className="form-label small fw-semibold">Profile photo (JPEG/PNG, up to 2 MB)
                                                        <input className="form-control form-control-sm" type="file" accept="image/jpeg,image/png" onChange={handleEditPhotoChange} />
                                                    </label>
                                                    {editForm.profilePhoto && (
                                                        <div className="d-flex align-items-center gap-2 mt-2">
                                                            <img src={editForm.profilePhoto} alt="Learner profile preview" className="rounded border" style={{ width: 48, height: 58, objectFit: 'cover' }} />
                                                            <button className="btn btn-sm btn-outline-secondary" type="button" onClick={() => setEditForm({ ...editForm, profilePhoto: '' })}>Remove photo</button>
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="col-12">
                                                    <label className="form-label small fw-semibold">Additional information
                                                        <textarea className="form-control form-control-sm" rows="2" maxLength={1000} value={editForm.notes} onChange={event => setEditForm({ ...editForm, notes: event.target.value })} />
                                                    </label>
                                                </div>
                                            </div>
                                            <div className="d-flex gap-2 mt-3">
                                                <button className="btn btn-sm btn-primary" type="submit" disabled={updatingId === application.id}>
                                                    <Save size={15} className="me-1" />Save details
                                                </button>
                                                <button className="btn btn-sm btn-outline-secondary" type="button" onClick={() => { setEditingId(null); setEditForm(null); }}>
                                                    <X size={15} className="me-1" />Cancel
                                                </button>
                                            </div>
                                        </form>
                                    )}
                                    {!application.archivedAt && ['SUBMITTED', 'REVIEWED'].includes(application.status) && (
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
                                    {!application.archivedAt && ['SUBMITTED', 'REVIEWED'].includes(application.status) && (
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
                                    {!application.archivedAt && ['EXAM_PASSED', 'EXAM_FAILED'].includes(application.status) && (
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
                                    {!application.archivedAt && application.status === 'ENROLLED' && (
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
            ) : filteredEnquiries.length === 0 ? (
                <div className="card border-0 shadow-sm rounded-4 p-5 text-center text-muted">
                    {enquiries.length === 0 ? 'No enquiries have been received yet.' : 'No enquiries match your search or filters.'}
                </div>
            ) : (
                <div className="row g-3">
                    {filteredEnquiries.map(enquiry => (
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
