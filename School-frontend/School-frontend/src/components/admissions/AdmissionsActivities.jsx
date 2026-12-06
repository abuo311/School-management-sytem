import React from 'react';

const AdmissionsActivities = ({ activities }) => {
    if (!activities?.length) return null;

    return (
        <section id="activities" data-nav-section="activities" className="admissions-activities admissions-section">
            <div className="admissions-section-heading">
                <span className="admissions-eyebrow">Life at our school</span>
                <h2>Activities and events.</h2>
                <p>Explore some of the activities our school community takes part in.</p>
            </div>
            <div className="admissions-activities-grid">
                {activities.map((activity, index) => (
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
    );
};

export default AdmissionsActivities;
