const AI_SERVICE_URL = (process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/$/, '');
const DEFAULT_TIMEOUT_MS = Number(process.env.AI_SERVICE_TIMEOUT_MS || 5000);

function withQuery(path, query = {}) {
    const params = new URLSearchParams();

    Object.entries(query).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
            params.set(key, String(value));
        }
    });

    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
}

async function aiRequest(path, init = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const headers = { ...(init.headers || {}) };
        if (init.body && !headers['Content-Type']) {
            headers['Content-Type'] = 'application/json';
        }

        const response = await fetch(`${AI_SERVICE_URL}${path}`, {
            ...init,
            headers,
            signal: controller.signal,
        });

        const text = await response.text();
        let data = {};

        if (text) {
            try {
                data = JSON.parse(text);
            } catch (error) {
                data = { error: text };
            }
        }

        if (!response.ok) {
            const detail = data.error || data.detail || `AI service request failed with status ${response.status}`;
            const error = new Error(detail);
            error.status = response.status;
            error.data = data;
            throw error;
        }

        return data;
    } catch (error) {
        if (error.name === 'AbortError') {
            throw new Error(`AI service request timed out after ${timeoutMs}ms`);
        }
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
}

async function aiGet(path, query = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
    return aiRequest(withQuery(path, query), { method: 'GET' }, timeoutMs);
}

async function aiPost(path, body = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
    return aiRequest(path, {
        method: 'POST',
        body: JSON.stringify(body),
    }, timeoutMs);
}

module.exports = {
    AI_SERVICE_URL,
    aiGet,
    aiPost,
};
