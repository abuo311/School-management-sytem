import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import API from '../services/api';
import { isApplicantRole, normalizeRole } from '../services/auth';
import { requestWithTransientRetry } from '../services/requestWithTransientRetry';
import PoweredBy from './PoweredBy';
import {
    Lock, User, LogIn, GraduationCap,
    Eye, EyeOff, Mail, Phone, HelpCircle, X, CreditCard
} from 'lucide-react';
import '../styles/LoginMobile.css';

const Login = () => {
    const navigate = useNavigate();
    const [credentials, setCredentials] = useState({ username: '', password: '' });
    const [loginError, setLoginError] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [showSupport, setShowSupport] = useState(false);
    const [showPlans, setShowPlans] = useState(false);
    const [subscriptionPlans, setSubscriptionPlans] = useState([]);
    const [plansError, setPlansError] = useState('');
    const [selectedPlan, setSelectedPlan] = useState(null);

    // NEW: State for school settings and loading flag
    const [schoolInfo, setSchoolInfo] = useState({ name: '', logo: null });
    const [isFetchingBranding, setIsFetchingBranding] = useState(true);

    const goldColor = 'var(--theme-accent, #1d4ed8)';
    const darkBg = '#1a1a1a';

    useEffect(() => {
        const fetchSchoolSettings = async () => {
            try {
                const res = await API.get('/settings/branding');
                if (res.data) {
                    setSchoolInfo({
                        name: res.data.schoolName || 'EDUMANAGER',
                        logo: res.data.logoUrl || null
                    });
                }
            } catch (err) {
                console.error("Could not load school branding");
                setSchoolInfo({ name: 'EDUMANAGER', logo: null });
            } finally {
                // Remove loading state once API call finishes
                setIsFetchingBranding(false);
            }
        };
        fetchSchoolSettings();
    }, []);

    useEffect(() => {
        API.get('/subscription/plans')
            .then(response => setSubscriptionPlans(response.data))
            .catch(() => setPlansError('Subscription plans are temporarily unavailable. Please try again later.'));
    }, []);

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoading(true);
        setLoginError('');

        try {
            const username = credentials.username.trim();
            const normalizedUsername = username.includes('@') ? username.toLowerCase() : username;
            const res = await requestWithTransientRetry(() => API.post('/auth/login', {
                username: normalizedUsername,
                password: credentials.password
            }));
            if (!res.data?.token) throw new Error('The server did not start a sign-in session. Please try again.');

            const userRole = normalizeRole(res.data.role);
            sessionStorage.clear();
            sessionStorage.setItem('token', res.data.token);
            sessionStorage.setItem('userRole', userRole);
            sessionStorage.setItem('userName', res.data.username);
            if (res.data.fullName) sessionStorage.setItem('fullName', res.data.fullName);
            if (res.data.profilePhoto) sessionStorage.setItem('profilePhoto', res.data.profilePhoto);
            sessionStorage.setItem('isAuthenticated', 'true');
            sessionStorage.setItem('appLastActivityAt', String(Date.now()));
            window.dispatchEvent(new Event('app:authenticated'));
            navigate(
                isApplicantRole(userRole)
                    ? '/apply'
                    : selectedPlan
                        ? `/dashboard/subscription?plan=${encodeURIComponent(selectedPlan.code)}`
                        : '/dashboard',
                { replace: true }
            );
        } catch (err) {
            const status = err.response?.status;
            setLoginError(status === 401 || status === 403
                ? 'Username or password is incorrect. Check your credentials and try again.'
                : !err.response
                    ? 'The sign-in service could not be reached. Check your connection and try again.'
                    : status >= 500
                        ? 'The sign-in service is temporarily unavailable. Please try again shortly.'
                        : err.response?.data?.message || err.message || 'Unable to sign in. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-page-container min-vh-100 d-flex flex-column align-items-center justify-content-center p-3 position-relative" style={{ backgroundColor: '#f4f4f4' }}>
            <div className="login-page-card card border-0 shadow-lg rounded-4 overflow-hidden">
                <div className="row g-0 h-100">

                    {/* LEFT SIDE: BRANDING */}
                    <div className="col-lg-6 d-none d-lg-flex flex-column align-items-center justify-content-center text-white p-5 position-relative"
                         style={{ backgroundColor: darkBg }}>
                        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, background: `radial-gradient(circle at 0% 0%, color-mix(in srgb, ${goldColor} 7%, transparent) 0%, transparent 50%)` }}></div>

                        {/* Logo with Loading Spinner */}
                        <div className={`mb-4 p-3 rounded-4 border border-2 shadow-lg d-flex align-items-center justify-content-center bg-white overflow-hidden transition-all ${isFetchingBranding ? 'opacity-50' : 'opacity-100'}`}
                             style={{ borderColor: goldColor, width: '180px', height: '136px', transition: '0.4s ease' }}>
                            {isFetchingBranding ? (
                                <div className="spinner-border text-warning" style={{ width: '2rem', height: '2rem' }}></div>
                            ) : schoolInfo.logo ? (
                                <img
                                    src={schoolInfo.logo}
                                    alt={`${schoolInfo.name || 'School'} logo`}
                                    fetchPriority="high"
                                    decoding="async"
                                    style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                                    onError={() => setSchoolInfo(previous => ({ ...previous, logo: null }))}
                                />
                            ) : (
                                <GraduationCap size={60} style={{ color: goldColor }}/>
                            )}
                        </div>

                        {/* DYNAMIC SCHOOL NAME with Fade-in */}
                        <div className={`text-center px-3 transition-all ${isFetchingBranding ? 'opacity-0' : 'opacity-100'}`} style={{ transition: '0.6s ease' }}>
                            <h1 className="fw-black display-6 mb-2 text-uppercase" style={{ letterSpacing: '2px', color: goldColor }}>
                                {schoolInfo.name}
                            </h1>
                            <div className="mb-4 mx-auto" style={{ height: '3px', width: '50px', backgroundColor: goldColor }}></div>
                            <p className="lead opacity-75 small text-uppercase fw-bold">Institutional Excellence Portal</p>
                        </div>
                    </div>

                    {/* RIGHT SIDE: FORM */}
                    <div className="col-lg-6 bg-white p-4 p-md-5 d-flex flex-column justify-content-center">
                        <div className="mobile-login-branding d-lg-none text-center mb-4">
                            <img
                                src={schoolInfo.logo || '/school-logo-v1.jpg'}
                                alt={`${schoolInfo.name || 'EDUMANAGER'} logo`}
                                className="mobile-login-logo"
                                fetchPriority="high"
                                decoding="async"
                                onError={(event) => {
                                    if (schoolInfo.logo) {
                                        setSchoolInfo(previous => ({ ...previous, logo: null }));
                                    } else {
                                        event.currentTarget.hidden = true;
                                    }
                                }}
                            />
                        </div>
                        <div className="mb-4 text-center text-lg-start">
                            <h3 className="fw-black text-dark mb-1 text-uppercase" style={{ fontSize: '1.5rem' }}>Account Login</h3>
                            <p className="text-muted small fw-bold">Enter authorized credentials to continue</p>
                        </div>

                        <form onSubmit={handleLogin}>
                            {loginError && <div className="alert alert-danger py-2 small" role="alert">{loginError}</div>}
                            <div className="mb-3">
                                <label className="form-label small fw-black text-muted text-uppercase" style={{ fontSize: '0.7rem' }}>Username</label>
                                <div className="input-group border-2 rounded-3 overflow-hidden shadow-sm">
                                    <span className="input-group-text bg-white border-end-0 text-muted px-3"><User size={18} style={{ color: goldColor }}/></span>
                                    <input type="text" className="form-control bg-white border-start-0 py-3 shadow-none fw-bold" placeholder="ADMIN NAME" value={credentials.username} onChange={(e) => { setCredentials({...credentials, username: e.target.value}); setLoginError(''); }} required />
                                </div>
                            </div>

                            <div className="mb-4">
                                <label className="form-label small fw-black text-muted text-uppercase" style={{ fontSize: '0.7rem' }}>Access Key</label>
                                <div className="input-group border-2 rounded-3 overflow-hidden shadow-sm">
                                    <span className="input-group-text bg-white border-end-0 text-muted px-3"><Lock size={18} style={{ color: goldColor }}/></span>
                                    <input type={showPassword ? "text" : "password"} className="form-control bg-white border-x-0 py-3 shadow-none fw-bold" placeholder="••••••••" autoComplete="current-password" aria-label="Password" value={credentials.password} onChange={(e) => { setCredentials({...credentials, password: e.target.value}); setLoginError(''); }} required />
                                    <button
                                        type="button"
                                        className="btn btn-outline-secondary bg-white border-start-0 text-muted px-3"
                                        onClick={() => setShowPassword(value => !value)}
                                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                                        aria-pressed={showPassword}
                                        title={showPassword ? 'Hide password' : 'Show password'}
                                    >
                                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                    </button>
                                </div>
                            </div>

                            <button className="btn btn-dark w-100 py-3 fw-black rounded-3 shadow d-flex align-items-center justify-content-center gap-2 text-uppercase"
                                    disabled={loading}>
                                {loading ? <span className="spinner-border spinner-border-sm" style={{ color: goldColor }}></span> : <><LogIn size={20} style={{ color: goldColor }} /><span>Sign In</span></>}
                            </button>
                        </form>

                        <div className="mt-4">
                            <button
                                type="button"
                                className="btn btn-outline-primary w-100 d-flex align-items-center justify-content-center gap-2"
                                onClick={() => setShowPlans(true)}
                            >
                                <CreditCard size={18} />
                                View plans and subscribe
                            </button>
                            {selectedPlan && (
                                <p className="small text-primary text-center mt-2 mb-0">
                                    Selected: {selectedPlan.name}. Sign in as an administrator to continue.
                                </p>
                            )}
                        </div>

                        <div className="text-center mt-3">
                            <Link to="/admissions" className="small fw-bold text-decoration-none">
                                View school information or apply for admission
                            </Link>
                        </div>

                        <div className="text-center mt-5 border-top pt-4">
                            <p className="text-muted fw-bold mb-1" style={{ fontSize: '0.65rem' }}>RESTRICTED ACCESS AREA</p>
                            <button
                                className="btn btn-link btn-sm text-decoration-none fw-black p-0 text-uppercase d-flex align-items-center gap-2 mx-auto"
                                style={{ color: darkBg, fontSize: '0.75rem' }}
                                onClick={() => setShowSupport(true)}
                            >
                                <HelpCircle size={14} style={{ color: goldColor }}/> System Support & Help
                            </button>
                        </div>
                    </div>
                </div>
            </div>

            {showPlans && (
                <div
                    className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
                    style={{ backgroundColor: 'rgba(0,0,0,0.75)', zIndex: 1050, overflowY: 'auto' }}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="subscription-plans-title"
                >
                    <section className="card border-0 rounded-4 shadow-lg p-4" style={{ maxWidth: 820, width: '100%', maxHeight: '90vh', overflowY: 'auto' }}>
                        <div className="d-flex justify-content-between align-items-start mb-3">
                            <div>
                                <h2 id="subscription-plans-title" className="h4 fw-bold mb-1">Choose a subscription plan</h2>
                                <p className="text-muted small mb-0">Start with a free one-month trial. Prices are in Ghana cedis.</p>
                            </div>
                            <button type="button" className="btn btn-link text-dark p-0" onClick={() => setShowPlans(false)} aria-label="Close subscription plans">
                                <X size={22} />
                            </button>
                        </div>
                        {plansError && <div className="alert alert-warning">{plansError}</div>}
                        {!plansError && subscriptionPlans.length === 0 && (
                            <div className="text-center text-muted py-4">
                                <span className="spinner-border spinner-border-sm me-2" role="status" />
                                Loading plans…
                            </div>
                        )}
                        <div className="row g-3">
                            {subscriptionPlans.map(plan => (
                                <div className="col-md-6" key={plan.code}>
                                    <article className="card h-100 border shadow-sm rounded-3 p-3">
                                        <div className="d-flex justify-content-between gap-2">
                                            <h3 className="h6 fw-bold mb-1">{plan.name}</h3>
                                            <span className="badge text-bg-light border">
                                                {plan.code.startsWith('PREMIUM') ? 'Premium' : 'Standard'}
                                            </span>
                                        </div>
                                        <p className="text-muted small mb-2">{plan.duration} access</p>
                                        <p className="h4 fw-bold mb-3">
                                            GHS {Number(plan.amount).toLocaleString('en-GH')}
                                        </p>
                                        <button
                                            type="button"
                                            className={`btn btn-sm ${selectedPlan?.code === plan.code ? 'btn-primary' : 'btn-outline-primary'}`}
                                            onClick={() => {
                                                setSelectedPlan(plan);
                                                setShowPlans(false);
                                            }}
                                        >
                                            {selectedPlan?.code === plan.code ? 'Selected' : 'Select this plan'}
                                        </button>
                                    </article>
                                </div>
                            ))}
                        </div>
                        <p className="small text-muted mt-3 mb-0">
                            After selecting a plan, sign in as your school administrator to continue to secure checkout.
                        </p>
                    </section>
                </div>
            )}

            {/* SUPPORT MODAL OVERLAY */}
            {showSupport && (
                <div className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center px-3" style={{ backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 1050 }}>
                    <div className="card border-0 rounded-4 shadow-lg" style={{ maxWidth: '450px', width: '100%', overflow: 'hidden' }}>
                        <div className="p-4 text-white d-flex justify-content-between align-items-center" style={{ backgroundColor: darkBg }}>
                            <h6 className="m-0 fw-black text-uppercase" style={{ letterSpacing: '1px' }}>Technical Support</h6>
                            <button className="btn btn-link text-white p-0" onClick={() => setShowSupport(false)}><X size={20}/></button>
                        </div>
                        <div className="p-4 bg-white">
                            <div className="d-flex align-items-start gap-3 mb-4">
                                <div className="p-2 rounded bg-light"><Mail size={20} style={{ color: goldColor }}/></div>
                                <div>
                                    <p className="mb-0 small fw-bold text-muted">EMAIL INQUIRIES</p>
                                    <p className="mb-0 fw-black">abuobernard@gmail.com</p>
                                </div>
                            </div>
                            <div className="d-flex align-items-start gap-3 mb-4">
                                <div className="p-2 rounded bg-light"><Phone size={20} style={{ color: goldColor }}/></div>
                                <div>
                                    <p className="mb-0 small fw-bold text-muted">HELPLINE (GH)</p>
                                    <p className="mb-0 fw-black">+233 0558770252</p>
                                    <p className="mb-0 fw-black">+233 0209943966</p>
                                </div>
                            </div>
                        </div>
                        <div className="p-3 bg-light text-center">
                            <button className="btn btn-dark btn-sm w-100 fw-bold rounded-pill py-2" onClick={() => setShowSupport(false)}>Close Window</button>
                        </div>
                    </div>
                </div>
            )}
            <p className="mt-4 text-muted small opacity-50 fw-bold text-uppercase" style={{ fontSize: '0.65rem' }}>
                &copy; 2026 {schoolInfo.name || 'EDUMANAGER'} &bull; v1.0.4 &bull; <PoweredBy />
            </p>
        </div>
    );
};

export default Login;