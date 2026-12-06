import React from 'react';
import { CheckCircle2, Send } from 'lucide-react';

const AdmissionsEnquiry = ({
    school,
    enquiry,
    setEnquiry,
    enquirySent,
    setEnquirySent,
    enquiryError,
    enquiryBusy,
    onSubmit
}) => (
    <section
        id="enquiry"
        data-nav-section="enquiry"
        className={`admissions-enquiry admissions-section${school?.enquiryBackgroundUrl ? ' has-custom-background' : ''}`}
        style={school?.enquiryBackgroundUrl ? { backgroundImage: `url("${school.enquiryBackgroundUrl}")` } : undefined}
    >
        <div className={`admissions-section-heading${school?.enquiryBackgroundUrl ? ' has-background-panel' : ''}`}>
            <span className="admissions-eyebrow">Questions are welcome</span>
            <h2>Send us an enquiry.</h2>
            <p>No account is needed. Our school team will follow up using the contact details you provide.</p>
        </div>
        <div className="admissions-enquiry-layout">
            <div className={`admissions-enquiry-aside${school?.enquiryBackgroundUrl ? ' has-background-panel' : ''}`}>
                <h3>Not ready to apply?</h3>
                <p>Ask us about admissions, school life, fees, or anything else you would like to know.</p>
                {school?.headMasterName && (
                    <p className="admissions-headmaster">School leadership<br /><strong>{school.headMasterName}</strong></p>
                )}
            </div>
            <div className="admissions-form-card">
                {enquirySent ? (
                    <div className="admissions-success" role="status">
                        <CheckCircle2 size={34} />
                        <h3>Thank you for reaching out.</h3>
                        <p>Your enquiry has been sent to the school. We will be in touch.</p>
                        <button className="btn btn-outline-dark" type="button" onClick={() => setEnquirySent(false)}>Send another enquiry</button>
                    </div>
                ) : (
                    <form onSubmit={onSubmit} className="admissions-form">
                        {enquiryError && <div className="alert alert-danger py-2 small" role="alert">{enquiryError}</div>}
                        <div className="admissions-form-row">
                            <label>
                                Your name
                                <input className="form-control" value={enquiry.name} onChange={event => setEnquiry({ ...enquiry, name: event.target.value })} required maxLength={120} />
                            </label>
                            <label>
                                Email address
                                <input className="form-control" type="email" value={enquiry.email} onChange={event => setEnquiry({ ...enquiry, email: event.target.value })} required maxLength={150} />
                            </label>
                        </div>
                        <div className="admissions-form-row">
                            <label>
                                Phone number <span className="text-muted">(optional)</span>
                                <input className="form-control" type="tel" value={enquiry.phone} onChange={event => setEnquiry({ ...enquiry, phone: event.target.value })} maxLength={40} />
                            </label>
                            <label>
                                Subject
                                <input className="form-control" value={enquiry.subject} onChange={event => setEnquiry({ ...enquiry, subject: event.target.value })} required maxLength={150} />
                            </label>
                        </div>
                        <label>
                            Your message
                            <textarea className="form-control" rows="4" value={enquiry.message} onChange={event => setEnquiry({ ...enquiry, message: event.target.value })} required maxLength={2000} />
                        </label>
                        <button className="btn btn-dark admissions-submit" disabled={enquiryBusy}>
                            {enquiryBusy
                                ? <span className="spinner-border spinner-border-sm me-2" />
                                : <>Send enquiry <Send size={16} className="ms-2" /></>}
                        </button>
                    </form>
                )}
            </div>
        </div>
    </section>
);

export default AdmissionsEnquiry;
