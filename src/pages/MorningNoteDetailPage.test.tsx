import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MorningNoteDetail } from '@/types/api';
import { MorningNoteDetailPage } from './MorningNoteDetailPage';

vi.mock('@/api/morningNotes', () => ({
    listMorningNotes: vi.fn(),
    getMorningNote: vi.fn(),
}));

import { getMorningNote } from '@/api/morningNotes';

const detailFixture: MorningNoteDetail = {
    id: 42,
    generated_at: '2026-12-24T09:30:00+00:00',
    note_text:
        '## Overnight\n\n**PETR4** held steady after the risk review.\n\n- Brent flat\n- No new filings',
    status: 'completed',
    confidence_scores: { PETR4: { quant: 0.8, risk: 0.6 }, macro: 0.55 },
    data_freshness: { prices: '2026-12-24T09:25:00+00:00' },
    flags: [{ type: 'stale_data', detail: 'VALE3 prices from previous close' }],
    pipeline_run_id: 'run-123',
    recommendations: {
        PETR4: {
            action: 'keep',
            justification: 'Position unchanged after risk review.',
            confidence: 0.72,
        },
        VALE3: {
            action: 'buy',
            justification: 'Iron ore momentum with contained downside.',
            confidence: 0.64,
        },
    },
    recommendation: null,
    manager_name: 'Gabriel',
    company_ticker: null,
    company_name: null,
};

function httpError(status: number, data: unknown): AxiosError {
    const response = {
        data,
        status,
        statusText: 'error',
        headers: {},
        config: {} as InternalAxiosRequestConfig,
    } as unknown as AxiosResponse;
    return new AxiosError('Request failed', undefined, {} as InternalAxiosRequestConfig, undefined, response);
}

function renderDetail(path = '/notes/42') {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={[path]}>
                <Routes>
                    <Route path="/notes/:id" element={<MorningNoteDetailPage />} />
                </Routes>
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('MorningNoteDetailPage', () => {
    it('renders recommendations per ticker, note body and metadata', async () => {
        vi.mocked(getMorningNote).mockResolvedValue(detailFixture);
        renderDetail();

        expect(screen.getByLabelText('Loading morning note')).toBeInTheDocument();

        // Null company fields -> portfolio title, no crash.
        expect(await screen.findByRole('heading', { name: 'Portfolio note' })).toBeInTheDocument();
        expect(screen.getByText('Completed')).toBeInTheDocument();
        expect(screen.getByText(/Dec 24, 2026 · 06:30 BRT/)).toBeInTheDocument();
        expect(screen.getByText(/for Gabriel/)).toBeInTheDocument();

        // Per-ticker recommendations with confidence percent.
        expect(screen.getAllByText('PETR4').length).toBeGreaterThanOrEqual(2);
        expect(screen.getByText('keep')).toBeInTheDocument();
        expect(screen.getByText('72%')).toBeInTheDocument();
        expect(screen.getByText('Position unchanged after risk review.')).toBeInTheDocument();
        expect(screen.getByText('VALE3')).toBeInTheDocument();
        expect(screen.getByText('buy')).toBeInTheDocument();
        expect(screen.getByText('64%')).toBeInTheDocument();

        // Note body: heading, bold, bullets.
        expect(screen.getByRole('heading', { name: 'Overnight' })).toBeInTheDocument();
        expect(screen.getByText('PETR4', { selector: 'strong' })).toBeInTheDocument();
        expect(screen.getByText('Brent flat')).toBeInTheDocument();

        // Nested confidence flattened, freshness in BRT, flags joined.
        expect(screen.getByText('PETR4 · quant')).toBeInTheDocument();
        expect(screen.getByText('80%')).toBeInTheDocument();
        expect(screen.getByText('macro')).toBeInTheDocument();
        expect(screen.getByText('55%')).toBeInTheDocument();
        expect(screen.getByText('Dec 24, 2026 · 06:25 BRT')).toBeInTheDocument();
        expect(
            screen.getByText('stale_data — VALE3 prices from previous close'),
        ).toBeInTheDocument();

        expect(getMorningNote).toHaveBeenCalledWith(42);
    });

    it('renders a crooked recommendations payload without breaking', async () => {
        vi.mocked(getMorningNote).mockResolvedValue({
            ...detailFixture,
            recommendations: {
                PETR4: { action: 'HOLD', justification: null, confidence: 'high' },
                VALE3: 'buy',
            },
            confidence_scores: null,
            data_freshness: null,
            flags: 'stale',
        } as unknown as MorningNoteDetail);
        renderDetail();

        expect(await screen.findByText('HOLD')).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Overnight' })).toBeInTheDocument();
        expect(screen.queryByText('Confidence')).not.toBeInTheDocument();
    });

    it('falls back to the legacy recommendation when the map is empty', async () => {
        vi.mocked(getMorningNote).mockResolvedValue({
            ...detailFixture,
            recommendations: {},
            recommendation: {
                action: 'sell',
                confidence: 0.81,
                justification: 'Legacy verdict.',
                created_at: '2026-12-24T09:31:00+00:00',
            },
            company_ticker: 'PETR4',
            company_name: 'Petrobras',
        });
        renderDetail();

        expect(await screen.findByRole('heading', { name: 'Petrobras' })).toBeInTheDocument();
        expect(screen.getByText('sell')).toBeInTheDocument();
        expect(screen.getByText('81%')).toBeInTheDocument();
        expect(screen.getByText('Legacy verdict.')).toBeInTheDocument();
    });

    it.each(['pending', 'generating'] as const)(
        'shows the in-progress state for a %s note',
        async (status) => {
            vi.mocked(getMorningNote).mockResolvedValue({
                ...detailFixture,
                status,
                note_text: '',
                recommendations: {},
            });
            renderDetail();

            expect(
                await screen.findByText('This note is still being generated.'),
            ).toBeInTheDocument();
            expect(screen.getByText('No note text yet.')).toBeInTheDocument();
        },
    );

    it('shows the failed state and still renders partial text', async () => {
        vi.mocked(getMorningNote).mockResolvedValue({
            ...detailFixture,
            status: 'failed',
            note_text: 'Partial draft before the failure.',
            recommendations: {},
        });
        renderDetail();

        expect(
            await screen.findByText('Generation of this note failed.'),
        ).toBeInTheDocument();
        expect(screen.getByText('Partial draft before the failure.')).toBeInTheDocument();
    });

    it('shows not-found for a 404 and for an invalid id', async () => {
        vi.mocked(getMorningNote).mockRejectedValue(
            httpError(404, { code: 'NOT_FOUND', message: 'Morning note not found' }),
        );
        const { unmount } = renderDetail();
        expect(await screen.findByText('Note not found.')).toBeInTheDocument();
        unmount();

        renderDetail('/notes/abc');
        expect(screen.getByText('Note not found.')).toBeInTheDocument();
        // Only the 404 render hit the API.
        expect(getMorningNote).toHaveBeenCalledTimes(1);
    });

    it('shows a retryable error and recovers', async () => {
        vi.mocked(getMorningNote)
            .mockRejectedValueOnce(
                httpError(500, { code: 'INTERNAL_ERROR', message: 'Boom' }),
            )
            .mockResolvedValueOnce(detailFixture);
        renderDetail();

        expect(
            await screen.findByText('Could not load this morning note.'),
        ).toBeInTheDocument();
        expect(screen.getByText('Boom')).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(
            await screen.findByRole('heading', { name: 'Portfolio note' }),
        ).toBeInTheDocument();
    });
});
