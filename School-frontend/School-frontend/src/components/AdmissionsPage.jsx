import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
    ArrowRight, BookOpen, CheckCircle2, Eye, EyeOff, GraduationCap, MapPin, Phone,
    Mail, Menu, School, Send, ShieldCheck, X
} from 'lucide-react';
import API from '../services/api';
import { isApplicantRole, normalizeRole } from '../services/auth';
import { requestWithTransientRetry } from '../services/requestWithTransientRetry';
import PoweredBy from './PoweredBy';
import '../styles/Admissions.css';

const AdmissionsPage = () => {
    const navigate = useNavigate();
    const [school, setSchool] = useState(null);
    const [schoolError, setSchoolError] = useState('');
    const [subscriptionPlans, setSubscriptionPlans] = useState([]);
    const [subscriptionPlansLoading, setSubscriptionPlansLoading] = useState(true);
    const [subscriptionPlansError, setSubscriptionPlansError] = useState('');
    const [navigationOpen, setNavigationOpen] = useState(false);
    const [activeNavigationSection, setActiveNavigationSection] = useState('top');
    const [accountMode, setAccountMode] = useState('register');
    const [showAccountPassword, setShowAccountPassword] = useState(false);
    const [account, setAccount] = useState({ fullName: '', email: '', password: '' });
    const [accountError, setAccountError] = useState('');
    const [accountBusy, setAccountBusy] = useState(false);
    const [enquiry, setEnquiry] = useState({ name: '', email: '', phone: '', subject: '', message: '' });
    const [enquirySent, setEnquirySent] = useState(false);
    const [enquiryError, setEnquiryError] = useState('');
    const [enquiryBusy, setEnquiryBusy] = useState(false);

    useEffect(() => {
        let mounted = true;
        const loadSchoolInfo = async () => {
            try {
                const response = await API.get('/admissions/school-info', { params: { _: Date.now() } });
                if (mounted) {
                    setSchool(response.data);
                    setSchoolError('');
                }
            } catch {
                if (mounted) setSchoolError('School information is temporarily unavailable. Please try again later.');
            }
        };

        loadSchoolInfo();
        window.addEventListener('focus', loadSchoolInfo);
        return () => {
            mounted = false;
            window.removeEventListener('focus', loadSchoolInfo);
        };
    }, []);

    useEffect(() => {
        let mounted = true;
        API.get('/subscription/plans')
            .then(response => {
                if (mounted) setSubscriptionPlans(Array.isArray(response.data) ? response.data : []);
            })
            .catch(error => {
                if (mounted) {
                    setSubscriptionPlansError(error.response?.data?.message || 'Subscription plans are temporarily unavailable.');
                }
            })
            .finally(() => {
                if (mounted) setSubscriptionPlansLoading(false);
            });
        return () => { mounted = false; };
    }, []);

    useEffect(() => {
        if (!('IntersectionObserver' in window)) return undefined;

        const sectionElements = [
            document.querySelector('[data-nav-section="top"]'),
            document.getElementById('about'),
            document.getElementById('activities'),
            document.getElementById('plans'),
            document.getElementById('account'),
            document.getElementById('enquiry')
        ].filter(Boolean);

        const observer = new IntersectionObserver(entries => {
            const activeEntry = entries
                .filter(entry => entry.isIntersecting)
                .sort((first, second) => first.boundingClientRect.top - second.boundingClientRect.top)[0];
            if (activeEntry?.target.dataset.navSection) {
                setActiveNavigationSection(activeEntry.target.dataset.navSection);
            }
        }, { rootMargin: '-88px 0px -60% 0px', threshold: 0 });

        sectionElements.forEach(section => observer.observe(section));
        return () => observer.disconnect();
    }, [school?.activities?.length]);

    const handleNavigationClick = section => {
        setActiveNavigationSection(section);
        setNavigationOpen(false);
    };

    const storeSession = (user) => {
        sessionStorage.setItem('token', user.token);
        sessionStorage.setItem('userRole', normalizeRole(user.role));
        sessionStorage.setItem('userName', user.username);
        if (user.fullName) sessionStorage.setItem('fullName', user.fullName);
        if (user.profilePhoto) sessionStorage.setItem('profilePhoto', user.profilePhoto);
        sessionStorage.setItem('isAuthenticated', 'true');
        sessionStorage.setItem('appLastActivityAt', String(Date.now()));
        window.dispatchEvent(new Event('app:authenticated'));
    };

    const handleAccountSubmit = async (event) => {
        event.preventDefault();
        setAccountBusy(true);
        setAccountError('');
        const submittedMode = accountMode;
        const credentials = {
            username: account.email.trim().toLowerCase(),
            password: account.password
        };
        let accountCreated = false;
        let existingAccount = false;
        try {
            if (submittedMode === 'register') {
                try {
                    await API.post('/admissions/accounts', account);
                    accountCreated = true;
                } catch (registrationError) {
                    if (registrationError.response?.status !== 409) throw registrationError;
                    existingAccount = true;
                }
                setAccountMode('login');
            }
            const response = await requestWithTransientRetry(() => API.post('/auth/login', credentials));
            if (!isApplicantRole(response.data?.role) || !response.data?.token) {
                throw new Error('This portal is for applicant accounts. Use the staff sign-in page for school staff.');
            }
            storeSession(response.data);
            navigate('/apply', { replace: true });
        } catch (error) {
            const applicantOnlyError = error.message === 'This portal is for applicant accounts. Use the staff sign-in page for school staff.';
            const connectionError = !error.response && (error.request || error.code === 'ERR_NETWORK');
            setAccountError(applicantOnlyError
                ? error.message
                : accountCreated
                ? 'Your account was created, but we could not sign you in automatically. Sign in below with your email and password to continue.'
                : existingAccount
                    ? 'An account already exists for this email, but sign-in failed. Check your email and password.'
                : connectionError
                    ? 'The admissions server could not be reached. Make sure the backend is running, then try again.'
                    : error.response?.data?.message || (
                    submittedMode === 'register'
                        ? 'We could not create your account. Check your details or sign in if you already registered.'
                        : 'We could not sign you in. Check your email and password.'
                ));
        } finally {
            setAccountBusy(false);
        }
    };

    const handleEnquirySubmit = async (event) => {
        event.preventDefault();
        setEnquiryBusy(true);
        setEnquiryError('');
        try {
            await API.post('/admissions/enquiries', enquiry);
            setEnquirySent(true);
            setEnquiry({ name: '', email: '', phone: '', subject: '', message: '' });
        } catch (error) {
            setEnquiryError(error.response?.data?.message || 'Your enquiry could not be sent. Please try again.');
        } finally {
            setEnquiryBusy(false);
        }
    };

    const schoolName = school?.schoolName || 'Our School';
    const schoolAddress = school?.address || 'Contact the school for directions and campus details.';
    const formattedApplicationFee = school?.applicationFee == null
        ? null
        : Number(school.applicationFee).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const applicationFeeLabel = formattedApplicationFee
        ? `GHS ${formattedApplicationFee}`
        : schoolError ? 'temporarily unavailable' : 'loading';

    return (
        <main className="admissions-page" id="top">
            <header className="admissions-nav">
                <Link to="/admissions" className="admissions-brand" aria-label={`${schoolName} admissions home`}>
                    {school?.logoUrl
                        ? <img src={school.logoUrl} alt="" />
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
                       onClick={() => handleNavigationClick('top')}>Home</a>
                    <a href="#about" className={activeNavigationSection === 'about' ? 'active' : ''}
                       aria-current={activeNavigationSection === 'about' ? 'location' : undefined}
                       onClick={() => handleNavigationClick('about')}>About us</a>
                    {school?.activities?.length > 0 && (
                        <a href="#activities" className={activeNavigationSection === 'activities' ? 'active' : ''}
                           aria-current={activeNavigationSection === 'activities' ? 'location' : undefined}
                           onClick={() => handleNavigationClick('activities')}>Activities</a>
                    )}
                    <a href="#plans" className={activeNavigationSection === 'plans' ? 'active' : ''}
                       aria-current={activeNavigationSection === 'plans' ? 'location' : undefined}
                       onClick={() => handleNavigationClick('plans')}>Plans</a>
                    <a href="#enquiry" className={activeNavigationSection === 'enquiry' ? 'active' : ''}
                       aria-current={activeNavigationSection === 'enquiry' ? 'location' : undefined}
                       onClick={() => handleNavigationClick('enquiry')}>Enquiries</a>
                    <a href="#account" className={activeNavigationSection === 'account' ? 'active' : ''}
                       aria-current={activeNavigationSection === 'account' ? 'location' : undefined}
                       onClick={() => handleNavigationClick('account')}>Apply</a>
                    <Link to="/login" className="admissions-nav-login" onClick={() => setNavigationOpen(false)}>Staff sign in</Link>
                </nav>
            </header>

            <section data-nav-section="top" className={`admissions-hero${school?.admissionsBackgroundUrl ? ' has-custom-background' : ''}`}
                     style={school?.admissionsBackgroundUrl ? { backgroundImage: `url("${school.admissionsBackgroundUrl}")` } : undefined}>
                <div className={`admissions-hero-copy${school?.admissionsBackgroundUrl ? ' has-background-panel' : ''}`}>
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
                    <h2>{school?.motto || 'Learning, character, and opportunity.'}</h2>
                    <p>Learn about our school, ask a question, or create an account to apply.</p>
                    <div className="admissions-hero-card-footer">
                        <span><CheckCircle2 size={16} /> Applications reviewed by our team</span>
                    </div>
                </div>
            </section>

            <section id="about" data-nav-section="about" className={`admissions-about admissions-section${school?.aboutBackgroundUrl ? ' has-custom-background' : ''}`}
                     style={school?.aboutBackgroundUrl ? { backgroundImage: `url("${school.aboutBackgroundUrl}")` } : undefined}>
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

            {school?.activities?.length > 0 && (
                <section id="activities" data-nav-section="activities" className="admissions-activities admissions-section">
                    <div className="admissions-section-heading">
                        <span className="admissions-eyebrow">Life at our school</span>
                        <h2>Activities and events.</h2>
                        <p>Explore some of the activities our school community takes part in.</p>
                    </div>
                    <div className="admissions-activities-grid">
                        {school.activities.map((activity, index) => (
                            <article className="admissions-activity-card" key={`${activity.title}-${index}`}>
                                {activity.imageUrl && (
                                    <img src={activity.imageUrl} alt="" className="admissions-activity-image" />
                                )}
                                <div className="admissions-activity-card-content">
                                    <h3>{activity.title}</h3>
                                    {activity.description && <p>{activity.description}</p>}
                                </div>
                            </article>
                        ))}
                    </div>
                </section>
            )}

            <section id="plans" data-nav-section="plans" className="admissions-plans admissions-section">
                <div className="admissions-section-heading">
                    <span className="admissions-eyebrow">School portal subscriptions</span>
                    <h2>Plans for your school.</h2>
                    <p>Compare the available subscription options and contact us if you would like help choosing a plan.</p>
                </div>
                {subscriptionPlansError && <div className="alert alert-warning" role="status">{subscriptionPlansError}</div>}
                {subscriptionPlansLoading ? (
                    <div className="text-muted" role="status">Loading subscription plans…</div>
                ) : subscriptionPlans.length > 0 ? (
                    <div className="admissions-plans-grid">
                        {subscriptionPlans.map(plan => (
                            <article className="admissions-plan-card" key={plan.code}>
                                <span className="admissions-eyebrow">{plan.code.startsWith('PREMIUM') ? 'Premium' : 'Standard'}</span>
                                <h3>{plan.name}</h3>
                                <p className="admissions-plan-duration">{plan.duration} of school portal access</p>
                                <p className="admissions-plan-price">
                                    {plan.currency || 'GHS'} {Number(plan.amount).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </p>
                                <a href="#enquiry" onClick={() => setEnquiry(current => ({ ...current, subject: `Subscription plan: ${plan.name}` }))}>
                                    Ask us about this plan <ArrowRight size={16} />
                                </a>
                            </article>
                        ))}
                    </div>
                ) : (
                    !subscriptionPlansError && <p className="text-muted mb-0">No subscription plans are currently available.</p>
                )}
            </section>

            <section id="account" data-nav-section="account" className="admissions-account admissions-section">
                <div className="admissions-account-intro">
                    <span className="admissions-eyebrow">Your next step</span>
                    <h2>Create your applicant account first.</h2>
                    <p>Sign up with your email address, then complete the learner and guardian details. The application is submitted after the {applicationFeeLabel} application fee is confirmed by Paystack.</p>
                    <p className="text-muted">After successful sign-in, the applicant portal opens with the learner and parent/guardian form.</p>
                    <div className="admissions-fee-tag"><ShieldCheck size={18} /> Secure payment · {applicationFeeLabel}</div>
                </div>
                <div className="admissions-form-card">
                    <button
                        type="button"
                        className="btn btn-primary w-100 mb-3"
                        onClick={() => {
                            if (sessionStorage.getItem('token') && isApplicantRole(sessionStorage.getItem('userRole'))) {
                                navigate('/apply');
                                return;
                            }
                            setAccountMode('login');
                            setAccountError('Sign in to your applicant account to continue your application.');
                        }}
                    >
                        Continue to your application <ArrowRight size={16} className="ms-2" />
                    </button>
                    <div className="admissions-form-tabs" role="tablist" aria-label="Applicant account options">
                        <button type="button" className={accountMode === 'register' ? 'active' : ''} onClick={() => { setAccountMode('register'); setAccountError(''); setShowAccountPassword(false); }}>Create account</button>
                        <button type="button" className={accountMode === 'login' ? 'active' : ''} onClick={() => { setAccountMode('login'); setAccountError(''); setShowAccountPassword(false); }}>I already have an account</button>
                    </div>
                    {accountError && <div className="alert alert-danger py-2 small" role="alert">{accountError}</div>}
                    <form onSubmit={handleAccountSubmit} className="admissions-form">
                        {accountMode === 'register' && (
                            <label>
                                Your full name
                                <input className="form-control" value={account.fullName} onChange={event => setAccount({ ...account, fullName: event.target.value })} autoComplete="name" required maxLength={120} />
                            </label>
                        )}
                        <label>
                            Email address
                            <input className="form-control" type="email" value={account.email} onChange={event => setAccount({ ...account, email: event.target.value })} autoComplete="email" required maxLength={120} />
                        </label>
                        <div className="admissions-password-field">
                            <label htmlFor="applicant-account-password">Password</label>
                            <div className="input-group admissions-password-group">
                                <input
                                    id="applicant-account-password"
                                    className="form-control"
                                    type={showAccountPassword ? 'text' : 'password'}
                                    value={account.password}
                                    onChange={event => setAccount({ ...account, password: event.target.value })}
                                    autoComplete={accountMode === 'register' ? 'new-password' : 'current-password'}
                                    required
                                    minLength={8}
                                    maxLength={100}
                                />
                                <button
                                    type="button"
                                    className="btn admissions-password-toggle"
                                    onClick={() => setShowAccountPassword(visible => !visible)}
                                    aria-label={showAccountPassword ? 'Hide password' : 'Show password'}
                                    aria-pressed={showAccountPassword}
                                    title={showAccountPassword ? 'Hide password' : 'Show password'}
                                >
                                    {showAccountPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                            {accountMode === 'register' && <small className="text-muted">Use at least 8 characters.</small>}
                        </div>
                        <button className="btn btn-dark admissions-submit" disabled={accountBusy}>
                            {accountBusy ? <span className="spinner-border spinner-border-sm me-2" /> : <>{accountMode === 'register' ? 'Create account and continue' : 'Sign in and continue'} <ArrowRight size={16} className="ms-2" /></>}
                        </button>
                    </form>
                </div>
            </section>

            <section id="enquiry" data-nav-section="enquiry" className={`admissions-enquiry admissions-section${school?.enquiryBackgroundUrl ? ' has-custom-background' : ''}`}
                     style={school?.enquiryBackgroundUrl ? { backgroundImage: `url("${school.enquiryBackgroundUrl}")` } : undefined}>
                <div className={`admissions-section-heading${school?.enquiryBackgroundUrl ? ' has-background-panel' : ''}`}>
                    <span className="admissions-eyebrow">Questions are welcome</span>
                    <h2>Send us an enquiry.</h2>
                    <p>No account is needed. Our school team will follow up using the contact details you provide.</p>
                </div>
                <div className="admissions-enquiry-layout">
                    <div className={`admissions-enquiry-aside${school?.enquiryBackgroundUrl ? ' has-background-panel' : ''}`}>
                        <h3>Not ready to apply?</h3>
                        <p>Ask us about admissions, school life, fees, or anything else you would like to know.</p>
                        {school?.headMasterName && <p className="admissions-headmaster">School leadership<br /><strong>{school.headMasterName}</strong></p>}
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
                            <form onSubmit={handleEnquirySubmit} className="admissions-form">
                                {enquiryError && <div className="alert alert-danger py-2 small" role="alert">{enquiryError}</div>}
                                <div className="admissions-form-row">
                                    <label>Your name<input className="form-control" value={enquiry.name} onChange={event => setEnquiry({ ...enquiry, name: event.target.value })} required maxLength={120} /></label>
                                    <label>Email address<input className="form-control" type="email" value={enquiry.email} onChange={event => setEnquiry({ ...enquiry, email: event.target.value })} required maxLength={150} /></label>
                                </div>
                                <div className="admissions-form-row">
                                    <label>Phone number <span className="text-muted">(optional)</span><input className="form-control" type="tel" value={enquiry.phone} onChange={event => setEnquiry({ ...enquiry, phone: event.target.value })} maxLength={40} /></label>
                                    <label>Subject<input className="form-control" value={enquiry.subject} onChange={event => setEnquiry({ ...enquiry, subject: event.target.value })} required maxLength={150} /></label>
                                </div>
                                <label>Your message<textarea className="form-control" rows="4" value={enquiry.message} onChange={event => setEnquiry({ ...enquiry, message: event.target.value })} required maxLength={2000} /></label>
                                <button className="btn btn-dark admissions-submit" disabled={enquiryBusy}>
                                    {enquiryBusy ? <span className="spinner-border spinner-border-sm me-2" /> : <>Send enquiry <Send size={16} className="ms-2" /></>}
                                </button>
                            </form>
                        )}
                    </div>
                </div>
            </section>

            <footer className="admissions-footer">
                <span>© {new Date().getFullYear()} {schoolName}</span>
                <Link to="/login">Staff sign in</Link>
                <PoweredBy />
            </footer>
        </main>
    );
};

export default AdmissionsPage;
