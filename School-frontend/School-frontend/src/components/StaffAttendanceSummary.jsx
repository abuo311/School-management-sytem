import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ClipboardCheck, Loader2, RotateCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import API from '../services/api';

const STATUSES = [
    { key: 'PRESENT', label: 'Present' },
    { key: 'ABSENT', label: 'Absent' },
    { key: 'LATE', label: 'Late' },
    { key: 'LEAVE', label: 'Leave' },
    { key: 'UNMARKED', label: 'Unmarked' }
];

const getTodayLocal = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const createCounts = () => Object.fromEntries(STATUSES.map(status => [status.key, 0]));

const StaffAttendanceSummary = () => {
    const [date] = useState(getTodayLocal);
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [retry, setRetry] = useState(0);

    useEffect(() => {
        let isCurrentRequest = true;

        const loadAttendance = async () => {
            setLoading(true);
            setError('');
            try {
                const response = await API.get(`/staff-attendance/date/${date}`);
                if (!Array.isArray(response.data)) {
                    throw new Error('The server returned an invalid staff attendance summary.');
                }
                if (isCurrentRequest) setRecords(response.data);
            } catch (requestError) {
                if (isCurrentRequest) {
                    setError(requestError.response?.data?.message || requestError.message
                        || "Unable to load today's staff attendance summary.");
                }
            } finally {
                if (isCurrentRequest) setLoading(false);
            }
        };

        loadAttendance();
        return () => {
            isCurrentRequest = false;
        };
    }, [date, retry]);

    const summaries = useMemo(() => {
        const counts = {
            TEACHING: createCounts(),
            NON_TEACHING: createCounts()
        };

        records.forEach(record => {
            const group = record.staffGroup;
            if (group !== 'TEACHING' && group !== 'NON_TEACHING') return;

            const status = String(record.status || 'UNMARKED').trim().toUpperCase();
            counts[group][Object.hasOwn(counts[group], status) ? status : 'UNMARKED'] += 1;
        });

        const total = createCounts();
        STATUSES.forEach(status => {
            total[status.key] = counts.TEACHING[status.key] + counts.NON_TEACHING[status.key];
        });

        return [
            { key: 'TEACHING', label: 'Teaching staff', counts: counts.TEACHING },
            { key: 'NON_TEACHING', label: 'Non-teaching staff', counts: counts.NON_TEACHING },
            { key: 'TOTAL', label: 'Total staff', counts: total }
        ];
    }, [records]);

    const formattedDate = new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric'
    });

    return (
        <section className="card border-0 shadow-sm rounded-4 p-4 bg-white" aria-label="Staff attendance summary">
            <header className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-3">
                <div>
                    <h2 className="h5 fw-bold mb-1">
                        <ClipboardCheck size={19} className="text-primary me-2" />
                        Staff attendance today
                    </h2>
                    <p className="text-muted small mb-0">
                        <CalendarDays size={14} className="me-1" aria-hidden="true" />
                        {formattedDate}
                    </p>
                </div>
                <Link to="/dashboard/staff-attendance" className="btn btn-outline-primary btn-sm">
                    Open staff attendance
                </Link>
            </header>

            {loading ? (
                <div className="text-center py-4" role="status">
                    <Loader2 className="animate-spin text-primary" size={26} />
                    <span className="visually-hidden">Loading staff attendance summary</span>
                </div>
            ) : error ? (
                <div className="alert alert-danger d-flex flex-wrap justify-content-between align-items-center gap-2 mb-0" role="alert">
                    <span>{error}</span>
                    <button type="button" className="btn btn-sm btn-outline-danger"
                            onClick={() => setRetry(current => current + 1)}>
                        <RotateCw size={14} className="me-1" aria-hidden="true" />
                        Retry
                    </button>
                </div>
            ) : (
                <div className="table-responsive">
                    <table className="table table-sm table-hover align-middle mb-0">
                        <thead>
                            <tr>
                                <th scope="col">Staff group</th>
                                {STATUSES.map(status => (
                                    <th scope="col" className="text-center" key={status.key}>{status.label}</th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {summaries.map(summary => (
                                <tr key={summary.key} className={summary.key === 'TOTAL' ? 'fw-bold table-light' : ''}>
                                    <th scope="row">{summary.label}</th>
                                    {STATUSES.map(status => (
                                        <td className="text-center" key={status.key}>{summary.counts[status.key]}</td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
};

export default StaffAttendanceSummary;
