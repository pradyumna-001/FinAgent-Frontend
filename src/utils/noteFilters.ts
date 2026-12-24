import type { MorningNoteListItem } from '@/types/api';

/**
 * Client-side history search for the morning-note list (Lote C, C2).
 *
 * The list contract has no query params: GET /morning-notes returns the
 * manager's most recent 50 notes (backend LIMIT 50, no ticker/date
 * parameters — verified against the backend route and
 * src/api/morningNotes.ts). Filtering therefore runs over the notes
 * already loaded; notes older than the 50 most recent are not
 * searchable until the backend grows filter parameters.
 *
 * Dates compare by BRT calendar day, the same day the list renders
 * (formatBrtDateTime), so a note shown as "Dec 24, 06:30 BRT" matches
 * the Dec 24 filter even though its UTC timestamp is Dec 24 09:30.
 * Empty string means "filter not set".
 */
export interface NoteFilters {
    /** Exact ticker (case-insensitive); portfolio notes have none. */
    ticker: string;
    /** First BRT day included, `YYYY-MM-DD`. */
    from: string;
    /** Last BRT day included, `YYYY-MM-DD`. */
    to: string;
}

export const emptyNoteFilters: NoteFilters = { ticker: '', from: '', to: '' };

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar day in `YYYY-MM-DD` form. */
export function isValidDayKey(value: string): boolean {
    if (!DAY_KEY_PATTERN.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
    );
}

const brtDayFormat = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

/** BRT calendar day of an ISO timestamp as `YYYY-MM-DD`, or null. */
export function brtDayKey(iso: string): string | null {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return null;
    const parts = brtDayFormat.formatToParts(date);
    const get = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find((part) => part.type === type)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * Filters from the URL (`?ticker=PETR4&from=2026-12-01&to=2026-12-24`).
 * Invalid dates are dropped instead of filtering everything out, so a
 * hand-edited or stale link degrades to "no date filter".
 */
export function parseNoteFilters(params: URLSearchParams): NoteFilters {
    const from = params.get('from') ?? '';
    const to = params.get('to') ?? '';
    return {
        ticker: (params.get('ticker') ?? '').trim().toUpperCase(),
        from: isValidDayKey(from) ? from : '',
        to: isValidDayKey(to) ? to : '',
    };
}

export function hasActiveFilters(filters: NoteFilters): boolean {
    return filters.ticker !== '' || filters.from !== '' || filters.to !== '';
}

/** Both dates set and the start is after the end: matches nothing. */
export function isInvertedRange(filters: NoteFilters): boolean {
    return filters.from !== '' && filters.to !== '' && filters.from > filters.to;
}

/** Distinct tickers present in the loaded notes, sorted, for the select. */
export function availableTickers(notes: MorningNoteListItem[]): string[] {
    const tickers = new Set<string>();
    for (const note of notes) {
        const ticker = note.ticker?.trim();
        if (ticker) tickers.add(ticker);
    }
    return [...tickers].sort((a, b) => a.localeCompare(b));
}

/**
 * Notes matching every active filter. A ticker filter excludes
 * portfolio notes (ticker null); a date filter excludes notes whose
 * generated_at does not parse, since their day is unknown.
 */
export function filterNotes(
    notes: MorningNoteListItem[],
    filters: NoteFilters,
): MorningNoteListItem[] {
    const ticker = filters.ticker.trim().toUpperCase();
    return notes.filter((note) => {
        if (ticker !== '' && note.ticker?.trim().toUpperCase() !== ticker) {
            return false;
        }
        if (filters.from !== '' || filters.to !== '') {
            const day = brtDayKey(note.generated_at);
            if (day === null) return false;
            if (filters.from !== '' && day < filters.from) return false;
            if (filters.to !== '' && day > filters.to) return false;
        }
        return true;
    });
}
