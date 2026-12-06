import React from 'react';
import { ArrowRight } from 'lucide-react';

const AdmissionsPlans = ({ plans, loading, error, onAskAboutPlan }) => (
    <section id="plans" data-nav-section="plans" className="admissions-plans admissions-section">
        <div className="admissions-section-heading">
            <span className="admissions-eyebrow">School portal subscriptions</span>
            <h2>Plans for your school.</h2>
            <p>Compare the available subscription options and contact us if you would like help choosing a plan.</p>
        </div>
        {error && <div className="alert alert-warning" role="status">{error}</div>}
        {loading ? (
            <div className="text-muted" role="status">Loading subscription plans…</div>
        ) : plans.length > 0 ? (
            <div className="admissions-plans-grid">
                {plans.map(plan => (
                    <article className="admissions-plan-card" key={plan.code}>
                        <span className="admissions-eyebrow">{plan.code.startsWith('PREMIUM') ? 'Premium' : 'Standard'}</span>
                        <h3>{plan.name}</h3>
                        <p className="admissions-plan-duration">{plan.duration} of school portal access</p>
                        <p className="admissions-plan-price">
                            {plan.currency || 'GHS'} {Number(plan.amount).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </p>
                        <a href="#enquiry" onClick={() => onAskAboutPlan(plan.name)}>
                            Ask us about this plan <ArrowRight size={16} />
                        </a>
                    </article>
                ))}
            </div>
        ) : (
            !error && <p className="text-muted mb-0">No subscription plans are currently available.</p>
        )}
    </section>
);

export default AdmissionsPlans;
