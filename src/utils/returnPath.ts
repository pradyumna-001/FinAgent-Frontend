const MAX_UNWRAP_DEPTH = 5;

function pathnameOf(path: string): string {
    const queryStart = path.indexOf('?');
    return queryStart === -1 ? path : path.slice(0, queryStart);
}

/**
 * Sanitize a post-login return path. A path pointing at /login itself is
 * unwrapped to its own `path` parameter (bounded), so repeated
 * expired-session redirects can never nest return paths. Anything unsafe
 * or unresolvable falls back to '/'.
 */
export function sanitizeReturnPath(raw: string | null | undefined): string {
    let current = raw ?? '';
    for (let depth = 0; depth < MAX_UNWRAP_DEPTH; depth++) {
        if (!current.startsWith('/') || current.startsWith('//')) return '/';
        if (pathnameOf(current) !== '/login') return current;
        const queryStart = current.indexOf('?');
        if (queryStart === -1) return '/';
        const inner = new URLSearchParams(current.slice(queryStart + 1)).get('path');
        if (!inner) return '/';
        current = inner;
    }
    return '/';
}

/**
 * Build the expired-session login URL for the current location. When the
 * user is already on /login, the existing (sanitized) return path is
 * preserved instead of wrapping the whole login URL as the new path.
 */
export function expiredLoginUrl(pathname: string, search: string): string {
    const returnPath =
        pathname === '/login'
            ? sanitizeReturnPath(new URLSearchParams(search).get('path'))
            : sanitizeReturnPath(pathname + search);
    return returnPath === '/'
        ? '/login?expired=1'
        : `/login?expired=1&path=${encodeURIComponent(returnPath)}`;
}
