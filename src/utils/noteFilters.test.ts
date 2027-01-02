import { describe, expect, it } from 'vitest';
import type { MorningNoteListItem } from '@/types/api';
import {
    availableTickers,
    brtDayKey,
    emptyNoteFilters,
    filterNotes,
    hasActiveFilters,
    isInvertedRange,
    isValidDayKey,
    parseNoteFilters,
} from './noteFilters';

// generated_at is UTC; 09:30 UTC = 06:30 BRT on the same calendar day.
const notes: MorningNoteListItem[] = [
    {
        id: 1,
        generated_at: '2026-12-24T09:30:00+00:00',
        note_text: 'Petrobras note.',
        status: 'completed',
        ticker: 'PETR4',
        company_name: 'Petrobras',
    },
    {
        id: 2,
        generated_at: '2026-12-23T09:30:00+00:00',
        note_text: 'Vale note.',
        status: 'completed',
        ticker: 'VALE3',
        company_name: 'Vale',
    },
    {
        id: 3,
        generated_at: '2026-12-22T09:30:00+00:00',
        note_text: 'Older Petrobras note.',
        status: 'completed',
        ticker: 'PETR4',
        company_name: 'Petrobras',
    },
    {
        id: 4,
        generated_at: '2026-12-21T09:30:00+00:00',
        note_text: 'Portfolio overview.',
        status: 'completed',
        ticker: null,
        company_name: null,
    },
];

const ids = (list: MorningNoteListItem[]) => list.map((note) => note.id);

describe('filterNotes', () => {
    it('returns everything when no filter is set', () => {
        expect(ids(filterNotes(notes, emptyNoteFilters))).toEqual([1, 2, 3, 4]);
    });

    it('filters by ticker, excluding portfolio notes', () => {
        expect(ids(filterNotes(notes, { ...emptyNoteFilters, ticker: 'PETR4' }))).toEqual([
            1, 3,
        ]);
        expect(ids(filterNotes(notes, { ...emptyNoteFilters, ticker: 'vale3' }))).toEqual([2]);
    });

    it('filters by BRT day range, both ends inclusive', () => {
        expect(
            ids(filterNotes(notes, { ...emptyNoteFilters, from: '2026-12-23' })),
        ).toEqual([1, 2]);
        expect(ids(filterNotes(notes, { ...emptyNoteFilters, to: '2026-12-22' }))).toEqual([
            3, 4,
        ]);
        expect(
            ids(
                filterNotes(notes, {
                    ...emptyNoteFilters,
                    from: '2026-12-22',
                    to: '2026-12-23',
                }),
            ),
        ).toEqual([2, 3]);
        // A single day: from == to.
        expect(
            ids(
                filterNotes(notes, {
                    ...emptyNoteFilters,
                    from: '2026-12-24',
                    to: '2026-12-24',
                }),
            ),
        ).toEqual([1]);
    });

    it('uses the BRT day, not the UTC day, at the boundary', () => {
        // 2026-12-24T01:30Z is still Dec 23, 22:30 in BRT.
        const lateNight: MorningNoteListItem = {
            ...notes[0],
            id: 5,
            generated_at: '2026-12-24T01:30:00+00:00',
        };
        expect(brtDayKey(lateNight.generated_at)).toBe('2026-12-23');
        expect(
            ids(filterNotes([lateNight], { ...emptyNoteFilters, from: '2026-12-24' })),
        ).toEqual([]);
        expect(
            ids(filterNotes([lateNight], { ...emptyNoteFilters, to: '2026-12-23' })),
        ).toEqual([5]);
    });

    it('combines ticker and date (AND)', () => {
        expect(
            ids(
                filterNotes(notes, {
                    ticker: 'PETR4',
                    from: '2026-12-23',
                    to: '2026-12-24',
                }),
            ),
        ).toEqual([1]);
    });

    it('returns empty when nothing matches, including an inverted range', () => {
        expect(ids(filterNotes(notes, { ...emptyNoteFilters, ticker: 'ITUB4' }))).toEqual([]);
        const inverted = { ...emptyNoteFilters, from: '2026-12-24', to: '2026-12-22' };
        expect(isInvertedRange(inverted)).toBe(true);
        expect(ids(filterNotes(notes, inverted))).toEqual([]);
    });

    it('excludes unparseable dates only while a date filter is active', () => {
        const broken: MorningNoteListItem = { ...notes[0], id: 6, generated_at: 'not-a-date' };
        expect(ids(filterNotes([broken], emptyNoteFilters))).toEqual([6]);
        expect(
            ids(filterNotes([broken], { ...emptyNoteFilters, from: '2026-12-01' })),
        ).toEqual([]);
    });
});

describe('availableTickers', () => {
    it('lists distinct tickers sorted, ignoring portfolio notes', () => {
        expect(availableTickers(notes)).toEqual(['PETR4', 'VALE3']);
        expect(availableTickers([])).toEqual([]);
    });
});

describe('parseNoteFilters', () => {
    it('reads ticker/from/to from the URL and normalizes the ticker', () => {
        const params = new URLSearchParams('ticker=petr4&from=2026-12-01&to=2026-12-24');
        expect(parseNoteFilters(params)).toEqual({
            ticker: 'PETR4',
            from: '2026-12-01',
            to: '2026-12-24',
        });
    });

    it('drops invalid dates instead of filtering everything out', () => {
        const params = new URLSearchParams('from=24-12-2026&to=2026-02-30');
        expect(parseNoteFilters(params)).toEqual(emptyNoteFilters);
        expect(hasActiveFilters(parseNoteFilters(params))).toBe(false);
    });

    it('defaults to no filters for an empty query string', () => {
        expect(parseNoteFilters(new URLSearchParams())).toEqual(emptyNoteFilters);
    });
});

describe('isValidDayKey', () => {
    it('accepts real days and rejects impossible ones', () => {
        expect(isValidDayKey('2026-12-24')).toBe(true);
        expect(isValidDayKey('2024-02-29')).toBe(true);
        expect(isValidDayKey('2026-02-29')).toBe(false);
        expect(isValidDayKey('2026-13-01')).toBe(false);
        expect(isValidDayKey('')).toBe(false);
    });
});
