const RETRYABLE_STATUS_CODES = [502, 503, 504];

const isRetryableError = error =>
    error?.code !== 'ERR_CANCELED'
    && (!error?.response || RETRYABLE_STATUS_CODES.includes(error.response.status));

export const requestWithTransientRetry = async request => {
    try {
        return await request();
    } catch (error) {
        if (!isRetryableError(error)) throw error;

        await new Promise(resolve => window.setTimeout(resolve, 750));
        return request();
    }
};
