import axios from 'axios';
import { notify } from './notifications';

// Support LAN development hosts as well as environment-specific production APIs.
const isLocalhost = 
    window.location.hostname === 'localhost' || 
    window.location.hostname === '127.0.0.1';

const configuredBaseURL = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, '');
const baseURL = configuredBaseURL || (
    import.meta.env.DEV || isLocalhost
        ? `http://${window.location.hostname}:8080/api`
        : 'https://school-management-sytem.onrender.com/api'
);

const API = axios.create({
    baseURL: baseURL, 
    headers: {
        'Content-Type': 'application/json'
    }
});

const SCHOOL_SETTINGS_CACHE_TTL_MS = 30_000;
let schoolSettingsResponse = null;
let schoolSettingsExpiresAt = 0;
let schoolSettingsRequest = null;
let schoolSettingsCacheVersion = 0;

export const clearSchoolSettingsCache = () => {
    schoolSettingsCacheVersion += 1;
    schoolSettingsResponse = null;
    schoolSettingsExpiresAt = 0;
    schoolSettingsRequest = null;
};

export const getSchoolSettings = () => {
    if (schoolSettingsResponse && Date.now() < schoolSettingsExpiresAt) {
        return Promise.resolve(schoolSettingsResponse);
    }
    if (schoolSettingsRequest) return schoolSettingsRequest;

    const requestVersion = schoolSettingsCacheVersion;
    const request = API.get('/settings')
        .then((response) => {
            if (requestVersion === schoolSettingsCacheVersion) {
                schoolSettingsResponse = response;
                schoolSettingsExpiresAt = Date.now() + SCHOOL_SETTINGS_CACHE_TTL_MS;
            }
            return response;
        })
        .finally(() => {
            if (schoolSettingsRequest === request) schoolSettingsRequest = null;
        });

    schoolSettingsRequest = request;
    return request;
};

// REQUEST INTERCEPTOR
API.interceptors.request.use((config) => {
    const token = sessionStorage.getItem('token');

    if (import.meta.env.DEV) {
        console.debug(`[API Request] Path: ${config.url} | Resolved BaseURL: ${baseURL}`);
    }
    
    const publicAdmissionEndpoint = [
        '/admissions/school-info',
        '/admissions/enquiries',
        '/admissions/accounts'
    ].some(path => config.url === path || config.url.endsWith(path));

    // Allow public school information, applicant registration, and enquiries without a login token.
    if (publicAdmissionEndpoint || (config.method?.toLowerCase() === 'get' &&
        (config.url.endsWith('/settings') || config.url.endsWith('/subscription/plans')))) {
        return config;
    }

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    } else {
        console.warn(`[API Auth] WARNING: No token found for ${config.url}`);
    }

    return config;
}, (error) => {
    return Promise.reject(error);
});

// RESPONSE INTERCEPTOR
API.interceptors.response.use(
    (response) => {
        const requestUrl = response.config.url || '';
        const method = (response.config.method || 'get').toLowerCase();
        if (
            ['post', 'put', 'patch', 'delete'].includes(method)
            && (requestUrl === '/settings' || requestUrl.startsWith('/settings/'))
        ) {
            clearSchoolSettingsCache();
        }
        if (requestUrl.includes('/auth/login')) {
            notify('Signed in successfully.', 'success');
            window.dispatchEvent(new Event('app:authenticated'));
        } else if (['post', 'put', 'patch', 'delete'].includes(method)
            && !requestUrl.includes('/paystack/initialize')
            && !requestUrl.includes('/subscription/checkout')) {
            const responseMessage = typeof response.data === 'string'
                ? response.data
                : response.data?.message;
            const defaultMessage = method === 'delete'
                ? 'Deleted successfully.'
                : method === 'post'
                    ? 'Action completed successfully.'
                    : 'Changes saved successfully.';
            notify(responseMessage || defaultMessage, 'success');
        }
        return response;
    },
    (error) => {
        if (axios.isCancel(error) || error.code === 'ERR_CANCELED') {
            return Promise.reject(error);
        }

        const requestUrl = error.config?.url || '';
        const status = error.response?.status;
        if (!error.response) {
            notify('Connection lost. Check your internet connection and try again.', 'offline');
        } else if (requestUrl.includes('/auth/login') && (status === 401 || status === 403)) {
            notify('Username or password mismatch. Check your credentials and try again.', 'error');
        } else if (status === 401) {
            notify('Your session is no longer valid. Please sign in again.', 'warning');
        } else if (status === 403) {
            notify('You do not have permission to perform this action.', 'error');
        } else {
            const responseMessage = typeof error.response.data === 'string'
                ? error.response.data
                : error.response.data?.message;
            const fallbackMessage = status >= 500
                ? 'The service is temporarily unavailable. Please try again.'
                : 'The action could not be completed. Please try again.';
            notify(responseMessage || fallbackMessage, 'error');
        }

        if (status === 403) {
            console.error("[API Error] 403 Forbidden: Check JWT or Permissions.");
        }
        return Promise.reject(error);
    }
);

export default API;