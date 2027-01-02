import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFeedback } from '@/api/morningNotes';
import { ApiError } from '@/utils/apiError';
import { FeedbackButton } from './FeedbackButton';
import { FeedbackModal } from './FeedbackModal';

vi.mock('@/api/morningNotes', () => ({ createFeedback: vi.fn() }));
const mockCreate = vi.mocked(createFeedback);

function renderWithClient(ui: React.ReactElement) {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('FeedbackButton', () => {
    beforeEach(() => vi.clearAllMocks());

    it('is disabled when note is not completed', () => {
        renderWithClient(<FeedbackButton noteId={1} noteStatus="pending" />);
        expect(screen.getByRole('button', { name: /give feedback/i })).toBeDisabled();
    });

    it('opens the modal when completed', async () => {
        renderWithClient(<FeedbackButton noteId={1} noteStatus="completed" />);
        await userEvent.click(screen.getByRole('button', { name: /give feedback/i }));
        expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
});

describe('FeedbackModal', () => {
    beforeEach(() => vi.clearAllMocks());

    it('shows justification error on blur when too short', async () => {
        renderWithClient(<FeedbackModal noteId={1} onClose={vi.fn()} />);
        await userEvent.type(screen.getByLabelText(/justification/i), 'short');
        await userEvent.tab();
        expect(await screen.findByText(/at least 10 characters/i)).toBeInTheDocument();
    });

    it('submits and closes on success', async () => {
        mockCreate.mockResolvedValue({ id: 7, created_at: '2026-12-22T00:00:00Z' });
        const onClose = vi.fn();
        renderWithClient(<FeedbackModal noteId={9} onClose={onClose} />);
        await userEvent.selectOptions(screen.getByLabelText(/your call/i), 'sell');
        await userEvent.type(screen.getByLabelText(/justification/i), 'dividend thesis no longer holds');
        await userEvent.click(screen.getByRole('button', { name: /send feedback/i }));
        expect(mockCreate).toHaveBeenCalledWith(9, {
            action: 'sell', justification: 'dividend thesis no longer holds', comment: null,
        });
        expect(onClose).toHaveBeenCalled();
    });

    it('closes on Escape while idle (shared Modal shell)', async () => {
        const onClose = vi.fn();
        renderWithClient(<FeedbackModal noteId={9} onClose={onClose} />);
        await userEvent.keyboard('{Escape}');
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('maps server 422 details onto fields', async () => {
        mockCreate.mockRejectedValue(
            new ApiError(422, 'VALIDATION_ERROR', 'Invalid', { justification: ['Server says too vague'] }),
        );
        renderWithClient(<FeedbackModal noteId={9} onClose={vi.fn()} />);
        await userEvent.type(screen.getByLabelText(/justification/i), 'dividend thesis no longer holds');
        await userEvent.click(screen.getByRole('button', { name: /send feedback/i }));
        expect(await screen.findByText('Server says too vague')).toBeInTheDocument();
    });

    it('shows duplicate (409) inside the modal instead of failing silently', async () => {
        mockCreate.mockRejectedValue(new ApiError(409, 'CONFLICT', 'Feedback already exists'));
        const onSuccess = vi.fn();
        renderWithClient(<FeedbackModal noteId={9} onClose={vi.fn()} onSuccess={onSuccess} />);
        await userEvent.type(screen.getByLabelText(/justification/i), 'dividend thesis no longer holds');
        await userEvent.click(screen.getByRole('button', { name: /send feedback/i }));
        expect(await screen.findByRole('alert')).toHaveTextContent(/already recorded/i);
        expect(screen.getByRole('dialog')).toBeInTheDocument();
        expect(onSuccess).toHaveBeenCalled();
    });

    it('shows a summary and focuses the field on invalid submit', async () => {
        renderWithClient(<FeedbackModal noteId={9} onClose={vi.fn()} />);
        await userEvent.type(screen.getByLabelText(/justification/i), 'short');
        await userEvent.click(screen.getByRole('button', { name: /send feedback/i }));
        expect(await screen.findByText(/fix the highlighted fields/i)).toBeInTheDocument();
        expect(screen.getByLabelText(/justification/i)).toHaveFocus();
        expect(mockCreate).not.toHaveBeenCalled();
    });
});
