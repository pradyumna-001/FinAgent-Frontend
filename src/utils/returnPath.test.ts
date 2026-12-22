import { describe, expect, it } from 'vitest';
import { expiredLoginUrl, sanitizeReturnPath } from './returnPath';

describe('sanitizeReturnPath', () => {
    it('keeps a protected destination', () => {
        expect(sanitizeReturnPath('/notes/42?tab=recs')).toBe('/notes/42?tab=recs');
    });

    it('drops a bare /login path', () => {
        expect(sanitizeReturnPath('/login')).toBe('/');
        expect(sanitizeReturnPath('/login?expired=1')).toBe('/');
    });

    it('unwraps a nested login path to the original destination', () => {
        const nested = '/login?expired=1&path=' + encodeURIComponent('/login?expired=1&path=%2Fnotes');
        expect(sanitizeReturnPath(nested)).toBe('/notes');
    });

    it('rejects external and protocol-relative paths', () => {
        expect(sanitizeReturnPath('https://evil.example')).toBe('/');
        expect(sanitizeReturnPath('//evil.example')).toBe('/');
        expect(sanitizeReturnPath(null)).toBe('/');
    });
});

describe('expiredLoginUrl', () => {
    it('captures the protected destination on first expiration', () => {
        expect(expiredLoginUrl('/notes', '')).toBe('/login?expired=1&path=%2Fnotes');
    });

    it('regression (#58): two consecutive expired redirects keep a stable, non-nested path', () => {
        const first = expiredLoginUrl('/notes', '');
        const firstUrl = new URL(first, 'http://localhost');
        const second = expiredLoginUrl(firstUrl.pathname, firstUrl.search);
        const secondUrl = new URL(second, 'http://localhost');
        const third = expiredLoginUrl(secondUrl.pathname, secondUrl.search);

        expect(second).toBe(first);
        expect(third).toBe(first);
        expect(second).not.toContain(encodeURIComponent('/login'));
    });

    it('drops the path when expiring on a bare login page', () => {
        expect(expiredLoginUrl('/login', '?expired=1')).toBe('/login?expired=1');
    });
});
