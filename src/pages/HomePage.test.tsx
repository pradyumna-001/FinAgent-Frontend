import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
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

function renderHome() {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter>
                <HomePage />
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
        // Skip link first (keyboard shortcut to main), then the note cards.
        expect(links.map((link) => link.getAttribute('href'))).toEqual([
            '#main-content',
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
