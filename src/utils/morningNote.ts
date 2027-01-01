import type { MorningNoteDetail, RecommendationAction } from '@/types/api';

/**
 * Defensive normalization for the morning-note detail payload.
 *
 * `recommendations`, `confidence_scores`, `data_freshness` and `flags`
 * are JSONB in the backend, so their runtime shape can drift from the
 * hand-mirrored types in src/types/api.ts. Everything here accepts
 * `unknown` and returns render-ready rows: a malformed entry is
 * skipped or coerced, never thrown. The note screen must not break
 * because one ticker's payload came back crooked.
 */

export interface RecommendationRow {
    ticker: string;
    /** Normalized action; 'unknown' when the payload says something else. */
    action: RecommendationAction | 'unknown';
    /** Raw action text for display when it is not buy/sell/keep. */
    actionLabel: string;
    justification: string;
    /** 0–100, or null when the payload has no usable confidence. */
    confidencePercent: number | null;
}

export interface LabelValueRow {
    label: string;
    value: string;
}

const KNOWN_ACTIONS: ReadonlySet<string> = new Set(['buy', 'sell', 'keep']);

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toFiniteNumber(value: unknown): number | null {
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) return parsed;
    }
    return null;
}

/**
 * Confidence arrives as 0–1 per contract, but tolerate a payload that
 * already carries a percent (e.g. 72). Returns null when unusable.
 */
export function confidenceToPercent(value: unknown): number | null {
    const numeric = toFiniteNumber(value);
    if (numeric === null) return null;
    const percent = numeric <= 1 ? numeric * 100 : numeric;
    return Math.min(100, Math.max(0, Math.round(percent)));
}

function toRecommendationRow(ticker: string, raw: unknown): RecommendationRow | null {
    if (!isRecord(raw)) return null;
    const rawAction = typeof raw.action === 'string' ? raw.action.trim() : '';
    const action = KNOWN_ACTIONS.has(rawAction.toLowerCase())
        ? (rawAction.toLowerCase() as RecommendationAction)
        : 'unknown';
    const justification =
        typeof raw.justification === 'string' ? raw.justification.trim() : '';
    return {
        ticker,
        action,
        actionLabel: action === 'unknown' ? rawAction || '—' : action,
        justification,
        confidencePercent: confidenceToPercent(raw.confidence),
    };
}

/**
 * Per-ticker recommendations as rows, sorted by ticker. Falls back to
 * the legacy single `recommendation` when the map is empty/missing so
 * older notes still show their verdict.
 */
export function normalizeRecommendations(
    detail: Pick<MorningNoteDetail, 'recommendations' | 'recommendation' | 'company_ticker'>,
): RecommendationRow[] {
    const rows: RecommendationRow[] = [];
    if (isRecord(detail.recommendations)) {
        for (const [ticker, raw] of Object.entries(detail.recommendations)) {
            const row = toRecommendationRow(ticker, raw);
            if (row) rows.push(row);
        }
    }
    rows.sort((a, b) => a.ticker.localeCompare(b.ticker));
    if (rows.length > 0) return rows;

    const legacy = toRecommendationRow(detail.company_ticker ?? '—', detail.recommendation);
    return legacy ? [legacy] : [];
}

/**
 * Confidence scores flattened to label/value rows. Handles both the
 * flat shape ({ quant: 0.8 }) and one nesting level
 * ({ PETR4: { quant: 0.8 } } or { quant: { PETR4: 0.8 } }).
 */
export function normalizeConfidenceScores(raw: unknown): LabelValueRow[] {
    if (!isRecord(raw)) return [];
    const rows: LabelValueRow[] = [];
    for (const [key, value] of Object.entries(raw)) {
        const flat = confidenceToPercent(value);
        if (flat !== null) {
            rows.push({ label: key, value: `${flat}%` });
            continue;
        }
        if (isRecord(value)) {
            for (const [innerKey, innerValue] of Object.entries(value)) {
                const nested = confidenceToPercent(innerValue);
                if (nested !== null) {
                    rows.push({ label: `${key} · ${innerKey}`, value: `${nested}%` });
                }
            }
        }
    }
    return rows;
}

/** Data-freshness timestamps as rows; non-string values are coerced. */
export function normalizeDataFreshness(
    raw: unknown,
    format: (iso: string) => string,
): LabelValueRow[] {
    if (!isRecord(raw)) return [];
    const rows: LabelValueRow[] = [];
    for (const [key, value] of Object.entries(raw)) {
        if (typeof value === 'string' && value.trim() !== '') {
            rows.push({ label: key, value: format(value) });
        }
    }
    return rows;
}

/**
 * Flags as display strings. Each flag is a record in the contract
 * (e.g. { type: 'stale_data', detail: '...' }); render its values
 * joined, tolerating plain strings and non-string values.
 */
export function normalizeFlags(raw: unknown): string[] {
    if (!Array.isArray(raw)) return [];
    const flags: string[] = [];
    for (const flag of raw) {
        if (typeof flag === 'string') {
            if (flag.trim() !== '') flags.push(flag.trim());
            continue;
        }
        if (isRecord(flag)) {
            const parts = Object.values(flag)
                .filter((value) => ['string','number','boolean'].includes(typeof value) && value !== '')
                .map((value) => String(value));
            if (parts.length > 0) flags.push(parts.join(' — '));
        }
    }
    return flags;
}

/** Title for a note: company, else ticker, else the portfolio label. */
export function noteTitle(note: {
    company_name?: string | null;
    ticker?: string | null;
    company_ticker?: string | null;
}): string {
    const company = note.company_name?.trim();
    if (company) return company;
    const ticker = (note.ticker ?? note.company_ticker)?.trim();
    if (ticker) return ticker;
    return 'Portfolio note';
}

/** Short plain-text excerpt of the note body for list cards. */
export function noteExcerpt(noteText: string, maxLength = 180): string {
    const plain = (typeof noteText === 'string' ? noteText : '')
        .replace(/^#{1,6}\s+/gm, '')
        .replace(/\*\*/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    if (plain.length <= maxLength) return plain;
    return `${plain.slice(0, maxLength).trimEnd()}…`;
}
