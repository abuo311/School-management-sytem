import React from 'react';
import { Link } from 'react-router-dom';
import { GraduationCap, Menu, X } from 'lucide-react';

const AdmissionsNavigation = ({
    schoolName,
    logoUrl,
    hasActivities,
    navigationOpen,
    setNavigationOpen,
    activeNavigationSection,
    onNavigationClick
}) => (
    <header className="admissions-nav">
        <Link to="/admissions" className="admissions-brand" aria-label={`${schoolName} admissions home`}>
            {logoUrl
                ? <img src={logoUrl} alt="" />
                : <span className="admissions-brand-icon"><GraduationCap size={24} /></span>}
            <span>{schoolName}</span>
        </Link>
        <button
            type="button"
            className="admissions-menu-toggle"
            aria-label={navigationOpen ? 'Close admissions menu' : 'Open admissions menu'}
            aria-expanded={navigationOpen}
            aria-controls="admissions-navigation-links"
            onClick={() => setNavigationOpen(open => !open)}
        >
            {navigationOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
        <nav id="admissions-navigation-links" className={navigationOpen ? 'is-open' : ''} aria-label="Admissions navigation">
            <a href="#top" className={activeNavigationSection === 'top' ? 'active' : ''}
               aria-current={activeNavigationSection === 'top' ? 'location' : undefined}
               onClick={() => onNavigationClick('top')}>Home</a>
            <a href="#about" className={activeNavigationSection === 'about' ? 'active' : ''}
               aria-current={activeNavigationSection === 'about' ? 'location' : undefined}
               onClick={() => onNavigationClick('about')}>About us</a>
            {hasActivities && (
                <a href="#activities" className={activeNavigationSection === 'activities' ? 'active' : ''}
                   aria-current={activeNavigationSection === 'activities' ? 'location' : undefined}
                   onClick={() => onNavigationClick('activities')}>Activities</a>
            )}
            <a href="#plans" className={activeNavigationSection === 'plans' ? 'active' : ''}
               aria-current={activeNavigationSection === 'plans' ? 'location' : undefined}
               onClick={() => onNavigationClick('plans')}>Plans</a>
            <a href="#enquiry" className={activeNavigationSection === 'enquiry' ? 'active' : ''}
               aria-current={activeNavigationSection === 'enquiry' ? 'location' : undefined}
               onClick={() => onNavigationClick('enquiry')}>Enquiries</a>
            <a href="#account" className={activeNavigationSection === 'account' ? 'active' : ''}
               aria-current={activeNavigationSection === 'account' ? 'location' : undefined}
               onClick={() => onNavigationClick('account')}>Apply</a>
            <Link to="/login" className="admissions-nav-login" onClick={() => setNavigationOpen(false)}>Staff sign in</Link>
        </nav>
    </header>
);

export default AdmissionsNavigation;
