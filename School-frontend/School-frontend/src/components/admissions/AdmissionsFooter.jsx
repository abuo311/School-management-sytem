import React from 'react';
import { Link } from 'react-router-dom';
import PoweredBy from '../PoweredBy';

const AdmissionsFooter = ({ schoolName }) => (
    <footer className="admissions-footer">
        <span>© {new Date().getFullYear()} {schoolName}</span>
        <Link to="/login">Staff sign in</Link>
        <PoweredBy />
    </footer>
);

export default AdmissionsFooter;
