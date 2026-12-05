let cachedCsrfToken: string | null = null;
let inflightCsrfRequest: Promise<string | null> | null = null;

export type UnauthorizedNotice = {
    status: number;
    code: string;
    message: string;
};

const unauthorizedListeners = new Set<(notice: UnauthorizedNotice) => void>();

export function subscribeUnauthorized(
    listener: (notice: UnauthorizedNotice) => void,
): () => void {
    unauthorizedListeners.add(listener);
    return () => unauthorizedListeners.delete(listener);
}

export function emitUnauthorized(notice: UnauthorizedNotice): void {
    for (const listener of unauthorizedListeners) {
        listener(notice);
    }
}

export function readCsrfCookie(): string | null {
    if (typeof document === 'undefined' || !document.cookie) {
        return null;
    }
    const pairs = document.cookie.split(';');
    for (const pair of pairs) {
        const idx = pair.indexOf('=');
        if (idx <= 0) continue;
        const name = pair.slice(0, idx).trim();
        if (name === 'XSRF-TOKEN') {
            const raw = pair.slice(idx + 1).trim();
            if (!raw) return null;
            try {
                return decodeURIComponent(raw);
            } catch {
                return raw;
            }
        }
    }
    return null;
}

export function readCsrfToken(): string | null {
    return readCsrfCookie() ?? cachedCsrfToken;
}

export function setCachedCsrfToken(token: string | null): void {
    cachedCsrfToken = token && token.trim() ? token : null;
}

export function clearCachedCsrfToken(): void {
    cachedCsrfToken = null;
}

export async function refreshCsrfToken(
    signal?: AbortSignal | null,
): Promise<string | null> {
    clearCachedCsrfToken();
    if (inflightCsrfRequest) {
        return inflightCsrfRequest;
    }
    inflightCsrfRequest = (async () => {
        try {
            const response = await fetch('/api/auth/csrf', {
                method: 'GET',
                credentials: 'same-origin',
                headers: { Accept: 'application/json' },
                signal: signal ?? undefined,
            });
            if (!response.ok) {
                return null;
            }
            const payload = (await response.json()) as {
                token?: unknown;
            } | null;
            const token =
                payload && typeof payload.token === 'string' && payload.token
                    ? payload.token
                    : readCsrfCookie();
            setCachedCsrfToken(token ?? null);
            return cachedCsrfToken;
        } catch {
            return null;
        } finally {
            inflightCsrfRequest = null;
        }
    })();
    return inflightCsrfRequest;
}

export async function ensureCsrfToken(
    signal?: AbortSignal | null,
): Promise<string | null> {
    const existing = readCsrfToken();
    if (existing) {
        return existing;
    }
    return refreshCsrfToken(signal);
}
