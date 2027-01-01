import { describe, expect, it } from 'vitest';
import type { MorningNoteDetail } from '@/types/api';
import {
    confidenceToPercent,
    normalizeConfidenceScores,
    normalizeDataFreshness,
    normalizeFlags,
    normalizeRecommendations,
    noteExcerpt,
    noteTitle,
} from './morningNote';

function detailWith(overrides: Partial<MorningNoteDetail>): MorningNoteDetail {
    return {
        id: 1,
        generated_at: '2026-12-24T09:30:00+00:00',
        note_text: 'Note',
        status: 'completed',
        confidence_scores: {},
        data_freshness: {},
        flags: [],
        pipeline_run_id: null,
        recommendations: {},
        recommendation: null,
        manager_name: 'Gabriel',
        company_ticker: null,
        company_name: null,
        ...overrides,
    };
}

describe('confidenceToPercent', () => {
    it('converts 0–1 to percent and clamps', () => {
        expect(confidenceToPercent(0.72)).toBe(72);
        expect(confidenceToPercent(1)).toBe(100);
        expect(confidenceToPercent(0)).toBe(0);
        expect(confidenceToPercent(-0.5)).toBe(0);
    });

    it('tolerates a value already in percent and numeric strings', () => {
        expect(confidenceToPercent(72)).toBe(72);
        expect(confidenceToPercent('0.5')).toBe(50);
        expect(confidenceToPercent(250)).toBe(100);
    });

    it('returns null for unusable values', () => {
        expect(confidenceToPercent(undefined)).toBeNull();
        expect(confidenceToPercent(null)).toBeNull();
        expect(confidenceToPercent('high')).toBeNull();
        expect(confidenceToPercent(Number.NaN)).toBeNull();
        expect(confidenceToPercent({ quant: 0.8 })).toBeNull();
    });
});

describe('normalizeRecommendations', () => {
    it('maps the per-ticker contract shape, sorted by ticker', () => {
        const rows = normalizeRecommendations(
            detailWith({
                recommendations: {
                    VALE3: { action: 'buy', justification: 'Momentum.', confidence: 0.64 },
                    PETR4: { action: 'keep', justification: 'Unchanged.', confidence: 0.72 },
                },
            }),
        );
        expect(rows).toEqual([
            {
                ticker: 'PETR4',
                action: 'keep',
                actionLabel: 'keep',
                justification: 'Unchanged.',
                confidencePercent: 72,
            },
            {
                ticker: 'VALE3',
                action: 'buy',
                actionLabel: 'buy',
                justification: 'Momentum.',
                confidencePercent: 64,
            },
        ]);
    });

    it('survives a crooked JSONB shape without throwing', () => {
        const rows = normalizeRecommendations(
            detailWith({
                recommendations: {
                    PETR4: { action: 'HOLD', justification: 42, confidence: 'high' },
                    VALE3: 'buy',
                    ITUB4: null,
                    BBAS3: { action: 'sell' },
                } as unknown as MorningNoteDetail['recommendations'],
            }),
        );
        expect(rows).toEqual([
            {
                ticker: 'BBAS3',
                action: 'sell',
                actionLabel: 'sell',
                justification: '',
                confidencePercent: null,
            },
            {
                ticker: 'PETR4',
                action: 'unknown',
                actionLabel: 'HOLD',
                justification: '',
                confidencePercent: null,
            },
        ]);
    });

    it('falls back to the legacy recommendation when the map is empty', () => {
        const rows = normalizeRecommendations(
            detailWith({
                company_ticker: 'PETR4',
                recommendation: {
                    action: 'keep',
                    confidence: 0.72,
                    justification: 'Legacy verdict.',
                    created_at: '2026-12-24T09:31:00+00:00',
                },
            }),
        );
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({ ticker: 'PETR4', action: 'keep', confidencePercent: 72 });
    });

    it('returns empty when there is no recommendation at all', () => {
        expect(normalizeRecommendations(detailWith({}))).toEqual([]);
        expect(
            normalizeRecommendations(
                detailWith({
                    recommendations: null as unknown as MorningNoteDetail['recommendations'],
                }),
            ),
        ).toEqual([]);
    });
});

describe('normalizeConfidenceScores', () => {
    it('flattens the flat per-agent shape', () => {
        expect(normalizeConfidenceScores({ quant: 0.8, risk: 0.6 })).toEqual([
            { label: 'quant', value: '80%' },
            { label: 'risk', value: '60%' },
        ]);
    });

    it('flattens one nesting level (per ticker or per agent)', () => {
        expect(
            normalizeConfidenceScores({ PETR4: { quant: 0.8, risk: 0.6 }, VALE3: { quant: 0.7 } }),
        ).toEqual([
            { label: 'PETR4 · quant', value: '80%' },
            { label: 'PETR4 · risk', value: '60%' },
            { label: 'VALE3 · quant', value: '70%' },
        ]);
    });

    it('skips unusable values and non-object payloads', () => {
        expect(normalizeConfidenceScores({ quant: 'high', risk: null })).toEqual([]);
        expect(normalizeConfidenceScores(null)).toEqual([]);
        expect(normalizeConfidenceScores([0.8])).toEqual([]);
        expect(normalizeConfidenceScores(undefined)).toEqual([]);
    });
});

describe('normalizeDataFreshness and normalizeFlags', () => {
    it('formats freshness timestamps and skips empty values', () => {
        const rows = normalizeDataFreshness(
            { prices: '2026-12-24T09:00:00+00:00', news: '', broken: 42 },
            (iso) => `fmt:${iso}`,
        );
        expect(rows).toEqual([{ label: 'prices', value: 'fmt:2026-12-24T09:00:00+00:00' }]);
        expect(normalizeDataFreshness(null, (iso) => iso)).toEqual([]);
    });

    it('renders flag records, strings and odd values', () => {
        expect(
            normalizeFlags([
                { type: 'stale_data', detail: 'VALE3 prices from previous close' },
                'manual review',
                { count: 3 },
                {},
                null,
                '',
            ]),
        ).toEqual(['stale_data — VALE3 prices from previous close', 'manual review', '3']);
        expect(normalizeFlags(undefined)).toEqual([]);
        expect(normalizeFlags('stale')).toEqual([]);
    });
});

describe('noteTitle and noteExcerpt', () => {
    it('prefers company, then ticker, then the portfolio label', () => {
        expect(noteTitle({ company_name: 'Petrobras', ticker: 'PETR4' })).toBe('Petrobras');
        expect(noteTitle({ company_name: null, ticker: 'PETR4' })).toBe('PETR4');
        expect(noteTitle({ company_name: null, company_ticker: 'VALE3' })).toBe('VALE3');
        expect(noteTitle({ company_name: null, ticker: null })).toBe('Portfolio note');
        expect(noteTitle({ company_name: '  ', ticker: '' })).toBe('Portfolio note');
    });

    it('strips markdown markers and truncates long excerpts', () => {
        expect(noteExcerpt('# Title\n\n**PETR4** held steady.')).toBe('Title PETR4 held steady.');
        const long = noteExcerpt('word '.repeat(60), 20);
        expect(long.length).toBeLessThanOrEqual(21);
        expect(long.endsWith('…')).toBe(true);
        expect(noteExcerpt('')).toBe('');
    });
});
