import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axe } from 'vitest-axe';
import { Modal } from '@/components/ui/modal/Modal';
import { useAuthStore } from '@/stores/authStore';
import type { MorningNoteDetail, MorningNoteListItem } from '@/types/api';
import { HomePage } from './HomePage';
import { MorningNoteDetailPage } from './MorningNoteDetailPage';

vi.mock('@/api/morningNotes', () => ({
    listMorningNotes: vi.fn(),
    getMorningNote: vi.fn(),
    createFeedback: vi.fn(),
}));

vi.mock('@/api/sse', () => ({
    subscribeSse: vi.fn(),
    SseConnectionError: class SseConnectionError extends Error {
        status?: number;
        constructor(message: string, status?: number) {
            super(message);
            this.name = 'SseConnectionError';
            this.status = status;
        }
    },
}));

import { subscribeSse, type SseClientOptions } from '@/api/sse';
import { getMorningNote, listMorningNotes } from '@/api/morningNotes';

let streamOptions: SseClientOptions<unknown> | null = null;

const listFixture: MorningNoteListItem[] = [
    {
        id: 42,
        generated_at: '2026-12-24T09:30:00+00:00',
        note_text: '**PETR4** held steady after the risk review.',
        status: 'completed',
        ticker: 'PETR4',
        company_name: 'Petrobras',
    },
];

const detailFixture: MorningNoteDetail = {
    id: 42,
    generated_at: '2026-12-24T09:30:00+00:00',
    note_text: '## Overnight\n\n**PETR4** held steady.\n\n- Brent flat',
    status: 'completed',
    confidence_scores: { macro: 0.55 },
    data_freshness: { prices: '2026-12-24T09:25:00+00:00' },
    flags: [{ type: 'stale_data', detail: 'VALE3 prices from previous close' }],
    pipeline_run_id: 'run-123',
    recommendations: {
        PETR4: { action: 'keep', justification: 'Position unchanged.', confidence: 0.72 },
    },
    recommendation: null,
    manager_name: 'Gabriel',
    company_ticker: null,
    company_name: null,
};

function renderHome() {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <QueryClientProvider client={queryClient}>
            <MemoryRouter>
                <HomePage />
            </MemoryRouter>
        </QueryClientProvider>,
    );
}

function renderDetail(path = '/notes/42') {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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
    streamOptions = null;
    vi.mocked(subscribeSse).mockImplementation((_url, options) => {
        streamOptions = options as SseClientOptions<unknown>;
        return { close: vi.fn() };
    });
    useAuthStore.setState({
        accessToken: 'tok',
        manager: { id: 1, name: 'Ana', email: 'ana@example.com', is_admin: false },
        isLoading: false,
    });
});

// axe in jsdom cannot measure color contrast or layout (touch-target
// size); those are covered by the min-h-11 classes + screenshots.
describe('accessibility (axe)', () => {
    it('note list has no axe violations', async () => {
        vi.mocked(listMorningNotes).mockResolvedValue(listFixture);
        const { container } = renderHome();
        await screen.findByText('Petrobras');
        expect((await axe(container)).violations).toEqual([]);
    });

    it('note detail has no axe violations', async () => {
        vi.mocked(getMorningNote).mockResolvedValue(detailFixture);
        const { container } = renderDetail();
        await screen.findByRole('heading', { name: 'Portfolio note' });
        expect((await axe(container)).violations).toEqual([]);
    });

    it('feedback dialog has no axe violations', async () => {
        vi.mocked(getMorningNote).mockResolvedValue(detailFixture);
        const { container } = renderDetail();
        await userEvent.click(await screen.findByRole('button', { name: 'Give feedback' }));
        expect(screen.getByRole('dialog', { name: 'Feedback on this note' })).toBeInTheDocument();
        expect((await axe(container)).violations).toEqual([]);
    });

    it('generating note with live pipeline steps has no axe violations', async () => {
        vi.mocked(getMorningNote).mockResolvedValue({
            ...detailFixture,
            status: 'generating',
            note_text: '',
            recommendations: {},
        });
        const { container } = renderDetail();
        await screen.findByText('Connecting to live progress…');
        act(() => streamOptions?.onOpen?.());
        act(() =>
            streamOptions?.onEvent({
                type: 'message',
                data: { event_type: 'agent_started', agent_name: 'macro', timestamp: 't' },
            }),
        );
        expect(screen.getByText('Macro context')).toBeInTheDocument();
        expect((await axe(container)).violations).toEqual([]);
    });
});

describe('accessibility (keyboard and focus)', () => {
    it('list tab order: skip link, sign out, then note cards', async () => {
        vi.mocked(listMorningNotes).mockResolvedValue(listFixture);
        renderHome();
        await screen.findByText('Petrobras');

        await userEvent.tab();
        expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByRole('button', { name: 'Sign out' })).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByRole('link', { name: /Petrobras/ })).toHaveFocus();
    });

    it('feedback flow by keyboard: open, cycle inside, Escape returns focus', async () => {
        vi.mocked(getMorningNote).mockResolvedValue(detailFixture);
        renderDetail();
        const opener = await screen.findByRole('button', { name: 'Give feedback' });

        await userEvent.tab(); // skip link
        await userEvent.tab(); // back link
        await userEvent.tab(); // give feedback
        expect(opener).toHaveFocus();
        await userEvent.keyboard('{Enter}');

        const select = screen.getByLabelText(/your call/i);
        expect(select).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByLabelText(/justification/i)).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByLabelText(/comment/i)).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
        await userEvent.tab();
        expect(screen.getByRole('button', { name: 'Send feedback' })).toHaveFocus();
        await userEvent.tab(); // wraps, never leaves the dialog
        expect(select).toHaveFocus();

        await userEvent.keyboard('{Escape}');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(opener).toHaveFocus();
    });

    it('Tab re-enters the dialog when focus sits on the panel itself', async () => {
        render(
            <Modal label="Example dialog" onClose={vi.fn()}>
                <h2>Example dialog</h2>
                <button type="button">First</button>
                <button type="button">Last</button>
            </Modal>,
        );
        const panel = screen.getByRole('dialog').firstElementChild as HTMLElement;
        panel.focus();
        await userEvent.tab();
        expect(screen.getByRole('button', { name: 'First' })).toHaveFocus();
        panel.focus();
        await userEvent.tab({ shift: true });
        expect(screen.getByRole('button', { name: 'Last' })).toHaveFocus();
    });

    it('invalid justification is described, marked invalid and focused', async () => {
        vi.mocked(getMorningNote).mockResolvedValue(detailFixture);
        renderDetail();
        await userEvent.click(await screen.findByRole('button', { name: 'Give feedback' }));

        const justification = screen.getByLabelText(/justification/i);
        expect(justification).toHaveAttribute(
            'aria-describedby',
            'feedback-justification-hint',
        );
        await userEvent.type(justification, 'short');
        await userEvent.click(screen.getByRole('button', { name: 'Send feedback' }));

        expect(
            await screen.findByText('Justification needs at least 10 characters'),
        ).toHaveAttribute('role', 'alert');
        expect(justification).toHaveAttribute('aria-invalid', 'true');
        expect(justification.getAttribute('aria-describedby')).toContain(
            'feedback-justification-error',
        );
        expect(justification).toHaveFocus();
    });
});

describe('accessibility (landmarks, headings, live regions)', () => {
    it('detail exposes one h1 and labelled regions in heading order', async () => {
        vi.mocked(getMorningNote).mockResolvedValue(detailFixture);
        renderDetail();
        await screen.findByRole('heading', { name: 'Portfolio note' });

        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(screen.getByRole('main')).toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'Recommendations' })).toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'Note' })).toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'Your feedback' })).toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'Note details' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 3, name: 'Confidence' })).toBeInTheDocument();
    });

    it('loading and not-found states still carry an h1 and a status region', async () => {
        vi.mocked(getMorningNote).mockReturnValue(new Promise(() => {}));
        const { unmount } = renderDetail();
        expect(screen.getByRole('status', { name: 'Loading morning note' })).toBeInTheDocument();
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        unmount();

        renderDetail('/notes/abc');
        expect(screen.getByRole('heading', { level: 2, name: 'Note not found.' })).toBeInTheDocument();
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    });

    it('pipeline steps announce politely without nesting live regions', async () => {
        vi.mocked(getMorningNote).mockResolvedValue({
            ...detailFixture,
            status: 'generating',
            note_text: '',
            recommendations: {},
        });
        renderDetail();
        await screen.findByText('Connecting to live progress…');
        act(() => streamOptions?.onOpen?.());
        act(() =>
            streamOptions?.onEvent({
                type: 'message',
                data: { event_type: 'agent_started', agent_name: 'macro', timestamp: 't' },
            }),
        );

        const status = screen.getByRole('status');
        expect(status).toHaveTextContent('This note is still being generated.');
        expect(status.querySelector('[aria-live]')).toBeNull();
        const steps = screen.getByRole('list', { name: 'Pipeline progress' });
        expect(steps).toHaveAttribute('aria-live', 'polite');
        expect(steps).toHaveTextContent('Macro context');
    });

    it('disabled feedback button points at its explanation', async () => {
        vi.mocked(getMorningNote).mockResolvedValue({ ...detailFixture, status: 'generating' });
        renderDetail();
        const button = await screen.findByRole('button', { name: 'Give feedback' });
        expect(button).toBeDisabled();
        expect(button).toHaveAttribute('aria-describedby', 'feedback-availability');
        expect(document.getElementById('feedback-availability')).toHaveTextContent(
            'Feedback is available once the note is completed.',
        );
    });
});
