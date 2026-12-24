import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MorningNoteDetail, MorningNoteListItem } from '@/types/api';
import { useMorningNote, useMorningNotes } from './useMorningNotes';

vi.mock('@/api/morningNotes', () => ({
    listMorningNotes: vi.fn(),
    getMorningNote: vi.fn(),
}));

import { getMorningNote, listMorningNotes } from '@/api/morningNotes';

const listFixture: MorningNoteListItem[] = [
    {
        id: 42,
        generated_at: '2026-12-24T09:30:00+00:00',
        note_text: 'PETR4 morning note...',
        status: 'completed',
        ticker: 'PETR4',
        company_name: 'Petrobras',
    },
];

const detailFixture: MorningNoteDetail = {
    id: 42,
    generated_at: '2026-12-24T09:30:00+00:00',
    note_text: 'PETR4 morning note...',
    status: 'completed',
    confidence_scores: { quant: 0.8 },
    data_freshness: {},
    flags: [],
    pipeline_run_id: null,
    recommendations: {
        PETR4: { action: 'keep', justification: 'Unchanged.', confidence: 0.72 },
    },
    recommendation: null,
    manager_name: 'Gabriel',
    company_ticker: 'PETR4',
    company_name: 'Petrobras',
};

function wrapper({ children }: { children: ReactNode }) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

beforeEach(() => {
    vi.clearAllMocks();
});

describe('useMorningNotes', () => {
    it('fetches the note list', async () => {
        vi.mocked(listMorningNotes).mockResolvedValue(listFixture);

        const { result } = renderHook(() => useMorningNotes(), { wrapper });

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data).toEqual(listFixture);
        expect(listMorningNotes).toHaveBeenCalledTimes(1);
    });

    it('surfaces a fetch error', async () => {
        vi.mocked(listMorningNotes).mockRejectedValue(new Error('boom'));

        const { result } = renderHook(() => useMorningNotes(), { wrapper });

        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(result.current.error).toBeInstanceOf(Error);
    });
});

describe('useMorningNote', () => {
    it('fetches the note detail by id', async () => {
        vi.mocked(getMorningNote).mockResolvedValue(detailFixture);

        const { result } = renderHook(() => useMorningNote(42), { wrapper });

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data?.recommendations.PETR4.action).toBe('keep');
        expect(getMorningNote).toHaveBeenCalledWith(42);
    });

    it('does not fetch for an invalid id', async () => {
        const { result } = renderHook(() => useMorningNote(Number.NaN), { wrapper });

        expect(result.current.fetchStatus).toBe('idle');
        expect(getMorningNote).not.toHaveBeenCalled();
    });
});
