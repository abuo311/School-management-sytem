import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import API from '../services/api';
import { isApplicantRole, normalizeRole } from '../services/auth';
import { requestWithTransientRetry } from '../services/requestWithTransientRetry';
import AdmissionsAbout from './admissions/AdmissionsAbout';
import AdmissionsActivities from './admissions/AdmissionsActivities';
import AdmissionsEnquiry from './admissions/AdmissionsEnquiry';
import AdmissionsFooter from './admissions/AdmissionsFooter';
import AdmissionsHero from './admissions/AdmissionsHero';
import AdmissionsNavigation from './admissions/AdmissionsNavigation';
import AdmissionsPlans from './admissions/AdmissionsPlans';
import ApplicantAccountSection from './admissions/ApplicantAccountSection';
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

    const handleContinueToApplication = () => {
        if (sessionStorage.getItem('token') && isApplicantRole(sessionStorage.getItem('userRole'))) {
            navigate('/apply');
            return;
        }
        setAccountMode('login');
        setAccountError('Sign in to your applicant account to continue your application.');
    };

    const handlePlanEnquiry = planName => {
        setEnquiry(current => ({ ...current, subject: `Subscription plan: ${planName}` }));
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
            <AdmissionsNavigation
                schoolName={schoolName}
                logoUrl={school?.logoUrl}
                hasActivities={Boolean(school?.activities?.length)}
                navigationOpen={navigationOpen}
                setNavigationOpen={setNavigationOpen}
                activeNavigationSection={activeNavigationSection}
                onNavigationClick={handleNavigationClick}
            />
            <AdmissionsHero backgroundUrl={school?.admissionsBackgroundUrl} motto={school?.motto} />
            <AdmissionsAbout school={school} schoolAddress={schoolAddress} schoolError={schoolError} />
            <AdmissionsActivities activities={school?.activities} />
            <AdmissionsPlans
                plans={subscriptionPlans}
                loading={subscriptionPlansLoading}
                error={subscriptionPlansError}
                onAskAboutPlan={handlePlanEnquiry}
            />
            <ApplicantAccountSection
                applicationFeeLabel={applicationFeeLabel}
                accountMode={accountMode}
                setAccountMode={setAccountMode}
                showAccountPassword={showAccountPassword}
                setShowAccountPassword={setShowAccountPassword}
                account={account}
                setAccount={setAccount}
                accountError={accountError}
                setAccountError={setAccountError}
                accountBusy={accountBusy}
                onSubmit={handleAccountSubmit}
                onContinue={handleContinueToApplication}
            />
            <AdmissionsEnquiry
                school={school}
                enquiry={enquiry}
                setEnquiry={setEnquiry}
                enquirySent={enquirySent}
                setEnquirySent={setEnquirySent}
                enquiryError={enquiryError}
                enquiryBusy={enquiryBusy}
                onSubmit={handleEnquirySubmit}
            />
            <AdmissionsFooter schoolName={schoolName} />
        </main>
    );
};

export default AdmissionsPage;
