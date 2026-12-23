export function csrfToken(): string {
    if (typeof document === 'undefined') return '';
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1] ?? '') : '';
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    const method = (init.method ?? 'GET').toUpperCase();
    if (!headers.has('Accept')) {
        headers.set('Accept', 'application/json');
    }
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }
    if (method !== 'GET' && method !== 'HEAD') {
        const token = csrfToken();
        if (token && !headers.has('X-XSRF-TOKEN')) {
            headers.set('X-XSRF-TOKEN', token);
        }
    }
    return fetch(input, {
        credentials: 'same-origin',
        ...init,
        headers,
    });
}

export async function extractErrorMessage(res: Response, fallback: string): Promise<string> {
    try {
        const data = (await res.json()) as {
            message?: string;
            error?: string;
            errors?: Record<string, string | string[]>;
        };
        if (data.errors) {
            const first = Object.values(data.errors)[0];
            if (Array.isArray(first) && first[0]) return first[0];
            if (typeof first === 'string' && first) return first;
        }
        if (data.message) return data.message;
        if (data.error) return data.error;
    } catch {
        // Fallback when response is not JSON
    }
    return fallback;
}
