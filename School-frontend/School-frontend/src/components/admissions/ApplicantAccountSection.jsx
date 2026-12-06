import React from 'react';
import { ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';

const ApplicantAccountSection = ({
    applicationFeeLabel,
    accountMode,
    setAccountMode,
    showAccountPassword,
    setShowAccountPassword,
    account,
    setAccount,
    accountError,
    setAccountError,
    accountBusy,
    onSubmit,
    onContinue
}) => (
    <section id="account" data-nav-section="account" className="admissions-account admissions-section">
        <div className="admissions-account-intro">
            <span className="admissions-eyebrow">Your next step</span>
            <h2>Create your applicant account first.</h2>
            <p>Sign up with your email address, then complete the learner and guardian details. The application is submitted after the {applicationFeeLabel} application fee is confirmed by Paystack.</p>
            <p className="text-muted">After successful sign-in, the applicant portal opens with the learner and parent/guardian form.</p>
            <div className="admissions-fee-tag"><ShieldCheck size={18} /> Secure payment · {applicationFeeLabel}</div>
        </div>
        <div className="admissions-form-card">
            <button type="button" className="btn btn-primary w-100 mb-3" onClick={onContinue}>
                Continue to your application <ArrowRight size={16} className="ms-2" />
            </button>
            <div className="admissions-form-tabs" role="tablist" aria-label="Applicant account options">
                <button
                    type="button"
                    className={accountMode === 'register' ? 'active' : ''}
                    aria-selected={accountMode === 'register'}
                    role="tab"
                    onClick={() => {
                        setAccountMode('register');
                        setAccountError('');
                        setShowAccountPassword(false);
                    }}
                >
                    Create account
                </button>
                <button
                    type="button"
                    className={accountMode === 'login' ? 'active' : ''}
                    aria-selected={accountMode === 'login'}
                    role="tab"
                    onClick={() => {
                        setAccountMode('login');
                        setAccountError('');
                        setShowAccountPassword(false);
                    }}
                >
                    I already have an account
                </button>
            </div>
            {accountError && <div className="alert alert-danger py-2 small" role="alert">{accountError}</div>}
            <form onSubmit={onSubmit} className="admissions-form">
                {accountMode === 'register' && (
                    <label>
                        Your full name
                        <input
                            className="form-control"
                            value={account.fullName}
                            onChange={event => setAccount({ ...account, fullName: event.target.value })}
                            autoComplete="name"
                            required
                            maxLength={120}
                        />
                    </label>
                )}
                <label>
                    Email address
                    <input
                        className="form-control"
                        type="email"
                        value={account.email}
                        onChange={event => setAccount({ ...account, email: event.target.value })}
                        autoComplete="email"
                        required
                        maxLength={120}
                    />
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
                    {accountBusy
                        ? <span className="spinner-border spinner-border-sm me-2" />
                        : <>{accountMode === 'register' ? 'Create account and continue' : 'Sign in and continue'} <ArrowRight size={16} className="ms-2" /></>}
                </button>
            </form>
        </div>
    </section>
);

export default ApplicantAccountSection;
