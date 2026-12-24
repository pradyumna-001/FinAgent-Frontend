import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { triggerPipeline } from '@/api/morningNotes';
import { listPortfolios } from '@/api/portfolios';
import { triggeredNoteId } from '@/hooks/useTriggerNote';
import { useAuthStore } from '@/stores/authStore';
import type { Portfolio, TriggerResponse } from '@/types/api';
import { TriggerNoteModal } from './TriggerNoteModal';

vi.mock('@/api/morningNotes', () => ({ triggerPipeline: vi.fn() }));
vi.mock('@/api/portfolios', () => ({ listPortfolios: vi.fn() }));

const mockTrigger = vi.mocked(triggerPipeline);
const mockPortfolios = vi.mocked(listPortfolios);

// Fixture for the ASSUMED GET /portfolios contract (id, name, tickers) —
// the backend endpoint does not exist yet; see src/api/portfolios.ts.
const portfoliosFixture: Portfolio[] = [
    { id: 10, name: 'Main portfolio', tickers: ['PETR4', 'VALE3'] },
    { id: 11, name: 'Banks', tickers: ['ITUB4'] },
];

const triggerFixture: TriggerResponse = {
    pipeline_run_id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
    morning_note_id: 44,
    portfolio_id: 11,
    tickers_count: 1,
    status: 'pending',
};

function renderModal(onClose = vi.fn(), onTriggered = vi.fn()) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
        <QueryClientProvider client={client}>
            <TriggerNoteModal onClose={onClose} onTriggered={onTriggered} />
        </QueryClientProvider>,
    );
    return { onClose, onTriggered };
}

beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
        accessToken: 'tok',
        manager: { id: 7, name: 'Ana', email: 'ana@example.com', is_admin: false },
        isLoading: false,
    });
});

describe('TriggerNoteModal', () => {
    it('shows a loading state while portfolios load', () => {
        mockPortfolios.mockReturnValue(new Promise(() => {}));
        renderModal();
        expect(screen.getByLabelText('Loading portfolios')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Generate note' })).toBeDisabled();
    });

    it('shows a load error with retry and recovers', async () => {
        mockPortfolios
            .mockRejectedValueOnce(new Error('Network Error'))
            .mockResolvedValueOnce(portfoliosFixture);
        renderModal();

        expect(
            await screen.findByText('Could not load your portfolios.'),
        ).toBeInTheDocument();
        await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
        expect(await screen.findByLabelText('Portfolio')).toBeInTheDocument();
    });

    it('explains when there are no portfolios and cannot submit', async () => {
        mockPortfolios.mockResolvedValue([]);
        renderModal();

        expect(
            await screen.findByText(/You have no portfolios yet/),
        ).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Generate note' })).toBeDisabled();
    });

    it('triggers with the signed-in manager and the selected portfolio', async () => {
        mockPortfolios.mockResolvedValue(portfoliosFixture);
        mockTrigger.mockResolvedValue(triggerFixture);
        const { onClose, onTriggered } = renderModal();

        const select = await screen.findByLabelText('Portfolio');
        expect(screen.getByRole('option', { name: /Main portfolio/ })).toBeInTheDocument();
        await userEvent.selectOptions(select, '11');
        await userEvent.click(screen.getByRole('button', { name: 'Generate note' }));

        expect(mockTrigger).toHaveBeenCalledWith({ manager_id: 7, portfolio_id: 11 });
        expect(onTriggered).toHaveBeenCalledWith(triggerFixture);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('keeps the modal open with an error when the trigger fails', async () => {
        mockPortfolios.mockResolvedValue(portfoliosFixture);
        mockTrigger.mockRejectedValue(new Error('Network Error'));
        const { onClose, onTriggered } = renderModal();

        await screen.findByLabelText('Portfolio');
        await userEvent.click(screen.getByRole('button', { name: 'Generate note' }));

        expect(
            await screen.findByText(
                'Could not start note generation. Please try again.',
            ),
        ).toBeInTheDocument();
        expect(onTriggered).not.toHaveBeenCalled();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('cannot be dismissed while the trigger is in flight', async () => {
        mockPortfolios.mockResolvedValue(portfoliosFixture);
        mockTrigger.mockReturnValue(new Promise(() => {}));
        const { onClose } = renderModal();

        await screen.findByLabelText('Portfolio');
        await userEvent.click(screen.getByRole('button', { name: 'Generate note' }));

        expect(screen.getByRole('button', { name: 'Starting...' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
        await userEvent.keyboard('{Escape}');
        expect(onClose).not.toHaveBeenCalled();
    });
});

describe('triggeredNoteId', () => {
    it('accepts the canonical integer id and rejects the UUID form', () => {
        expect(triggeredNoteId(triggerFixture)).toBe(44);
        expect(
            triggeredNoteId({
                ...triggerFixture,
                morning_note_id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
            }),
        ).toBeNull();
    });
});
