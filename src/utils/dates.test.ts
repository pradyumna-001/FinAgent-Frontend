import { describe, expect, it } from 'vitest';
import { formatBrtDate, formatBrtDateTime, formatBrtTime } from './dates';

describe('BRT date formatting', () => {
    it('converts a UTC timestamp to America/Sao_Paulo', () => {
        // 09:30 UTC = 06:30 BRT (UTC-3).
        expect(formatBrtDateTime('2026-12-24T09:30:00+00:00')).toBe(
            'Dec 24, 2026 · 06:30 BRT',
        );
        expect(formatBrtTime('2026-12-24T09:30:00+00:00')).toBe('06:30 BRT');
        expect(formatBrtDate('2026-12-24T09:30:00+00:00')).toBe('Thu, Dec 24, 2026');
    });

    it('rolls the calendar day back when BRT is still yesterday', () => {
        // 02:00 UTC on Dec 24 is 23:00 BRT on Dec 23.
        expect(formatBrtDateTime('2026-12-24T02:00:00+00:00')).toBe(
            'Dec 23, 2026 · 23:00 BRT',
        );
    });

    it('accepts a Z suffix and fractional seconds', () => {
        expect(formatBrtDateTime('2026-12-24T12:00:00.000Z')).toBe(
            'Dec 24, 2026 · 09:00 BRT',
        );
    });

    it('falls back to the raw value when unparseable', () => {
        expect(formatBrtDateTime('not-a-date')).toBe('not-a-date');
        expect(formatBrtDate('')).toBe('');
        expect(formatBrtTime('n/a')).toBe('n/a');
    });
});
