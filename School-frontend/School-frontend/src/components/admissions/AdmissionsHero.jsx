import React from 'react';
import { ArrowRight, BookOpen, CheckCircle2, School, ShieldCheck } from 'lucide-react';

const AdmissionsHero = ({ backgroundUrl, motto }) => (
    <section
        data-nav-section="top"
        className={`admissions-hero${backgroundUrl ? ' has-custom-background' : ''}`}
        style={backgroundUrl ? { backgroundImage: `url("${backgroundUrl}")` } : undefined}
    >
        <div className={`admissions-hero-copy${backgroundUrl ? ' has-background-panel' : ''}`}>
            <span className="admissions-eyebrow"><School size={15} /> Admissions information</span>
            <h1>A confident start<br />to a brighter future.</h1>
            <p>
                Discover a supportive learning community where every learner can grow,
                achieve, and find their path.
            </p>
            <a className="admissions-primary-link" href="#account">
                Start an application <ArrowRight size={17} />
            </a>
            <div className="admissions-hero-note"><ShieldCheck size={16} /> Secure online application and payment</div>
        </div>
        <div className="admissions-hero-card">
            <div className="admissions-hero-card-icon"><BookOpen size={24} /></div>
            <span className="admissions-eyebrow">A place to belong</span>
            <h2>{motto || 'Learning, character, and opportunity.'}</h2>
            <p>Learn about our school, ask a question, or create an account to apply.</p>
            <div className="admissions-hero-card-footer">
                <span><CheckCircle2 size={16} /> Applications reviewed by our team</span>
            </div>
        </div>
    </section>
);

export default AdmissionsHero;
