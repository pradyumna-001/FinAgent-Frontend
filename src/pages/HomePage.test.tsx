import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/authStore';
import type { MorningNoteListItem } from '@/types/api';
import { HomePage } from './HomePage';

vi.mock('@/api/morningNotes', () => ({
    listMorningNotes: vi.fn(),
    getMorningNote: vi.fn(),
}));

import { listMorningNotes } from '@/api/morningNotes';

const notesFixture: MorningNoteListItem[] = [
    {
        id: 42,
        generated_at: '2026-12-24T09:30:00+00:00',
        note_text: '**PETR4** held steady after the risk review.',
        status: 'completed',
        ticker: 'PETR4',
        company_name: 'Petrobras',
    },
    {
        id: 43,
        generated_at: '2026-12-23T09:30:00+00:00',
        note_text: 'Portfolio overview for the day.',
        status: 'generating',
        ticker: null,
        company_name: null,
    },
];

function LocationProbe() {
    const location = useLocation();
    return <p data-testid="location-search">{location.search}</p>;
}

function renderHome(initialEntry = '/') {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter initialEntries={[initialEntry]}>
                <HomePage />
                <LocationProbe />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
        accessToken: 'tok',
        manager: { id: 1, name: 'Ana', email: 'ana@example.com', is_admin: false },
        isLoading: false,
    });
});

describe('HomePage morning-note list', () => {
    it('shows a loading state, then the notes with BRT dates and detail links', async () => {
        vi.mocked(listMorningNotes).mockResolvedValue(notesFixture);
        renderHome();

        expect(screen.getByLabelText('Loading morning notes')).toBeInTheDocument();
        expect(await screen.findByText('Petrobras')).toBeInTheDocument();
        expect(screen.getByText('Portfolio note')).toBeInTheDocument();
        // 09:30 UTC renders as 06:30 BRT.
        expect(screen.getByText('Dec 24, 2026 · 06:30 BRT')).toBeInTheDocument();
        expect(screen.getByText('Completed')).toBeInTheDocument();
        expect(screen.getByText('Generating')).toBeInTheDocument();
        expect(screen.getByText('PETR4 held steady after the risk review.')).toBeInTheDocument();

        const links = screen.getAllByRole('link');
        expect(links.map((link) => link.getAttribute('href'))).toEqual([
            '/notes/42',
            '/notes/43',
        ]);
        expect(screen.getByText(/Signed in as Ana/)).toBeInTheDocument();
    });

    it('shows the empty state when there are no notes', async () => {
        vi.mocked(listMorningNotes).mockResolvedValue([]);
        renderHome();

        expect(await screen.findByText('No morning notes yet.')).toBeInTheDocument();
    });

    it('shows an error with retry and recovers', async () => {
        vi.mocked(listMorningNotes)
            .mockRejectedValueOnce(new Error('Network Error'))
            .mockResolvedValueOnce(notesFixture);
        renderHome();

        expect(
            await screen.findByText('Could not load your morning notes.'),
        ).toBeInTheDocument();

        await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(await screen.findByText('Petrobras')).toBeInTheDocument();
        expect(listMorningNotes).toHaveBeenCalledTimes(2);
    });
});

describe('HomePage history search (ticker + date filters)', () => {
    const historyFixture: MorningNoteListItem[] = [
        {
            id: 51,
            generated_at: '2026-12-24T09:30:00+00:00',
            note_text: 'Petrobras held steady.',
            status: 'completed',
            ticker: 'PETR4',
            company_name: 'Petrobras',
        },
        {
            id: 52,
            generated_at: '2026-12-23T09:30:00+00:00',
            note_text: 'Vale moved on iron ore.',
            status: 'completed',
            ticker: 'VALE3',
            company_name: 'Vale',
        },
        {
            id: 53,
            generated_at: '2026-12-22T09:30:00+00:00',
            note_text: 'Petrobras dividend watch.',
            status: 'completed',
            ticker: 'PETR4',
            company_name: 'Petrobras',
        },
        {
            id: 54,
            generated_at: '2026-12-21T09:30:00+00:00',
            note_text: 'Portfolio overview for the week.',
            status: 'completed',
            ticker: null,
            company_name: null,
        },
    ];

    const noteLinks = () =>
        screen.getAllByRole('link').map((link) => link.getAttribute('href'));

    it('filters by ticker, counts results, persists in the URL and clears', async () => {
        vi.mocked(listMorningNotes).mockResolvedValue(historyFixture);
        renderHome();

        expect(await screen.findByText('Showing 4 of 4 notes')).toBeInTheDocument();
        const tickerSelect = screen.getByLabelText('Ticker');
        expect(screen.getByRole('option', { name: 'PETR4' })).toBeInTheDocument();
        expect(screen.getByRole('option', { name: 'VALE3' })).toBeInTheDocument();

        await userEvent.selectOptions(tickerSelect, 'PETR4');
        expect(noteLinks()).toEqual(['/notes/51', '/notes/53']);
        expect(screen.getByText('Showing 2 of 4 notes')).toBeInTheDocument();
        expect(screen.getByTestId('location-search')).toHaveTextContent('?ticker=PETR4');
        // Filtering is client-side: no extra list request.
        expect(listMorningNotes).toHaveBeenCalledTimes(1);

        await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
        expect(noteLinks()).toEqual(['/notes/51', '/notes/52', '/notes/53', '/notes/54']);
        expect(screen.getByText('Showing 4 of 4 notes')).toBeInTheDocument();
        expect(screen.getByTestId('location-search')).toHaveTextContent('');
        expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    });

    it('filters by date range and combines with the ticker', async () => {
        vi.mocked(listMorningNotes).mockResolvedValue(historyFixture);
        renderHome();
        await screen.findByText('Showing 4 of 4 notes');

        fireEvent.change(screen.getByLabelText('From'), {
            target: { value: '2026-12-23' },
        });
        expect(noteLinks()).toEqual(['/notes/51', '/notes/52']);

        fireEvent.change(screen.getByLabelText('To'), {
            target: { value: '2026-12-23' },
        });
        expect(noteLinks()).toEqual(['/notes/52']);
        expect(screen.getByText('Showing 1 of 4 notes')).toBeInTheDocument();
        expect(screen.getByTestId('location-search')).toHaveTextContent(
            '?from=2026-12-23&to=2026-12-23',
        );

        // Combined: VALE3 on Dec 23 matches, PETR4 on Dec 23 does not.
        await userEvent.selectOptions(screen.getByLabelText('Ticker'), 'PETR4');
        expect(screen.getByText('No notes match these filters.')).toBeInTheDocument();
        expect(screen.getByText('Showing 0 of 4 notes')).toBeInTheDocument();

        // The empty state offers its own way back.
        const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' });
        await userEvent.click(clearButtons[clearButtons.length - 1]);
        expect(noteLinks()).toEqual(['/notes/51', '/notes/52', '/notes/53', '/notes/54']);
    });

    it('applies filters already present in the URL on load', async () => {
        vi.mocked(listMorningNotes).mockResolvedValue(historyFixture);
        renderHome('/?ticker=VALE3&from=2026-12-01&to=2026-12-31');

        expect(await screen.findByText('Showing 1 of 4 notes')).toBeInTheDocument();
        expect(noteLinks()).toEqual(['/notes/52']);
        expect(screen.getByLabelText('Ticker')).toHaveValue('VALE3');
        expect(screen.getByLabelText('From')).toHaveValue('2026-12-01');
        expect(screen.getByLabelText('To')).toHaveValue('2026-12-31');
    });

    it('shows the filtered empty state for a URL ticker with no notes', async () => {
        vi.mocked(listMorningNotes).mockResolvedValue(historyFixture);
        renderHome('/?ticker=ITUB4');

        expect(await screen.findByText('No notes match these filters.')).toBeInTheDocument();
        expect(screen.getByLabelText('Ticker')).toHaveValue('ITUB4');

        const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' });
        await userEvent.click(clearButtons[0]);
        expect(await screen.findByText('Showing 4 of 4 notes')).toBeInTheDocument();
    });

    it('flags an inverted date range from the URL', async () => {
        vi.mocked(listMorningNotes).mockResolvedValue(historyFixture);
        renderHome('/?from=2026-12-24&to=2026-12-22');

        expect(
            await screen.findByText('The start date is after the end date.'),
        ).toBeInTheDocument();
        expect(screen.getByText('No notes match these filters.')).toBeInTheDocument();
    });
});
