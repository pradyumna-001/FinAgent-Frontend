import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFeedback } from '@/api/morningNotes';
import { useUIStore } from '@/stores/uiStore';
import { useFeedback } from './useFeedback';

vi.mock('@/api/morningNotes', () => ({ createFeedback: vi.fn() }));
const mockCreate = vi.mocked(createFeedback);

function wrapper(client: QueryClient) {
    return ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
}

describe('useFeedback', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        useUIStore.setState({ toasts: [] });
    });

    it('posts payload, invalidates morning-notes and toasts on success', async () => {
        mockCreate.mockResolvedValue({ id: 1, created_at: '2026-12-22T00:00:00Z' });
        const client = new QueryClient();
        const invalidate = vi.spyOn(client, 'invalidateQueries');
        const { result } = renderHook(() => useFeedback(), { wrapper: wrapper(client) });
        await act(async () => {
            await result.current.mutateAsync({
                noteId: 42,
                payload: { action: 'sell', justification: 'thesis broke down', comment: null },
            });
        });
        expect(mockCreate).toHaveBeenCalledWith(42, {
            action: 'sell', justification: 'thesis broke down', comment: null,
        });
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['morning-notes'] });
        expect(useUIStore.getState().toasts.some((t) => t.type === 'success')).toBe(true);
    });

    it('propagates API errors without success toast', async () => {
        mockCreate.mockRejectedValue(new Error('422'));
        const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
        const { result } = renderHook(() => useFeedback(), { wrapper: wrapper(client) });
        await act(async () => {
            await expect(result.current.mutateAsync({
                noteId: 1, payload: { action: 'keep', justification: 'long enough text' },
            })).rejects.toThrow('422');
        });
        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(useUIStore.getState().toasts).toHaveLength(0);
    });
});
