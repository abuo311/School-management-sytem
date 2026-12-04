export const normalizeRole = role => String(role || '')
    .trim()
    .replace(/^ROLE_/i, '')
    .toUpperCase();

export const isApplicantRole = role => normalizeRole(role) === 'APPLICANT';
