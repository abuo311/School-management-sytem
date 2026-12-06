import React from 'react';
import { BookOpen, Mail, MapPin, Phone } from 'lucide-react';

const AdmissionsAbout = ({ school, schoolAddress, schoolError }) => (
    <section
        id="about"
        data-nav-section="about"
        className={`admissions-about admissions-section${school?.aboutBackgroundUrl ? ' has-custom-background' : ''}`}
        style={school?.aboutBackgroundUrl ? { backgroundImage: `url("${school.aboutBackgroundUrl}")` } : undefined}
    >
        <div className={`admissions-section-heading${school?.aboutBackgroundUrl ? ' has-background-panel' : ''}`}>
            <span className="admissions-eyebrow">Get to know us</span>
            <h2>Everything starts with a good conversation.</h2>
            <p>Explore school details below. You can view this information and send an enquiry without creating an account.</p>
        </div>
        {schoolError && <div className="alert alert-warning">{schoolError}</div>}
        <div className="admissions-info-grid">
            <article className="admissions-info-card">
                <span className="admissions-info-icon"><MapPin size={20} /></span>
                <h3>Visit us</h3>
                <p>{schoolAddress}</p>
            </article>
            <article className="admissions-info-card">
                <span className="admissions-info-icon"><Phone size={20} /></span>
                <h3>Call the school</h3>
                <p>{school?.phone || 'Phone details are not currently available.'}</p>
            </article>
            <article className="admissions-info-card">
                <span className="admissions-info-icon"><Mail size={20} /></span>
                <h3>Email us</h3>
                <p>{school?.email || 'Email details are not currently available.'}</p>
            </article>
            <article className="admissions-info-card">
                <span className="admissions-info-icon"><BookOpen size={20} /></span>
                <h3>Current school year</h3>
                <p>{school?.academicYear || 'Contact the school for the current academic year.'}{school?.currentTerm ? ` · ${school.currentTerm}` : ''}</p>
            </article>
        </div>
        {school?.classes?.length > 0 && (
            <div className="admissions-levels">
                <h3>Classes currently offered</h3>
                <div className="admissions-level-list">
                    {school.classes.map(className => <span key={className}>{className}</span>)}
                </div>
            </div>
        )}
    </section>
);

export default AdmissionsAbout;
