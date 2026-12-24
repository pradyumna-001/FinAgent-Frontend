import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SseConnectionError, subscribeSse, type SseClientOptions } from '@/api/sse';
import {
    applyPipelineEvent,
    isPipelineEvent,
    pipelineAgentLabel,
    useNotePipelineStream,
} from '@/hooks/useNotePipelineStream';

/**
 * The transport is fetch-based SSE (native EventSource cannot send the
 * Authorization header), so the mock seam is `subscribeSse` itself:
 * tests capture its options and drive onOpen/onEvent/onReconnect/onError
 * exactly as the real client would.
 */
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

type CapturedOptions = SseClientOptions<unknown>;

let captured: { url: string; options: CapturedOptions } | null;
let closeSpy: ReturnType<typeof vi.fn<() => void>>;
let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

function emit(data: unknown) {
    act(() => captured?.options.onEvent({ type: 'message', data }));
}

beforeEach(() => {
    vi.clearAllMocks();
    captured = null;
    closeSpy = vi.fn();
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    vi.mocked(subscribeSse).mockImplementation((url, options) => {
        captured = { url, options: options as CapturedOptions };
        return { close: closeSpy };
    });
});

describe('useNotePipelineStream', () => {
    it('does not subscribe while disabled (note already settled)', () => {
        const { result } = renderHook(() => useNotePipelineStream(42, false), { wrapper });
        expect(subscribeSse).not.toHaveBeenCalled();
        expect(result.current.connection).toBe('idle');
    });

    it('subscribes to the note stream and tracks live steps in order', () => {
        const { result } = renderHook(() => useNotePipelineStream(42, true), { wrapper });
        expect(captured?.url).toBe('/morning-notes/42/stream');
        expect(result.current.connection).toBe('connecting');

        act(() => captured?.options.onOpen?.());
        expect(result.current.connection).toBe('live');

        emit({ event_type: 'agent_started', agent_name: 'macro', timestamp: 't' });
        emit({ event_type: 'agent_completed', agent_name: 'macro', timestamp: 't' });
        emit({ event_type: 'agent_started', agent_name: 'quant', timestamp: 't' });

        expect(result.current.steps).toEqual([
            { agent: 'macro', label: 'Macro context', state: 'completed' },
            { agent: 'quant', label: 'Quant analysis', state: 'running' },
        ]);
    });

    it('note_ready closes the stream and invalidates detail + list', () => {
        const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
        const { result } = renderHook(() => useNotePipelineStream(42, true), { wrapper });

        emit({ event_type: 'note_ready', morning_note_id: 42, tickers: ['PETR4'], timestamp: 't' });

        expect(result.current.connection).toBe('ready');
        expect(closeSpy).toHaveBeenCalledOnce();
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['morning-notes', 42] });
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ['morning-notes'] });

        // Late events after the terminal one are ignored.
        emit({ event_type: 'agent_started', agent_name: 'send', timestamp: 't' });
        expect(result.current.steps).toEqual([]);
    });

    it('pipeline_failed settles as failed and invalidates', () => {
        const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
        const { result } = renderHook(() => useNotePipelineStream(42, true), { wrapper });

        emit({ event_type: 'pipeline_failed', agent_name: 'editor', error: 'boom', timestamp: 't' });

        expect(result.current.connection).toBe('failed');
        expect(closeSpy).toHaveBeenCalledOnce();
        expect(invalidate).toHaveBeenCalledTimes(2);
    });

    it('404 (no active run) falls back silently to polling', () => {
        const { result } = renderHook(() => useNotePipelineStream(42, true), { wrapper });

        act(() =>
            captured?.options.onError?.(new SseConnectionError('SSE connect failed with status 404', 404)),
        );

        expect(result.current.connection).toBe('fallback');
        expect(result.current.fallbackReason).toBe('no-active-run');
    });

    it('exhausted reconnection falls back as unavailable', () => {
        const { result } = renderHook(() => useNotePipelineStream(42, true), { wrapper });

        act(() => captured?.options.onError?.(new SseConnectionError('SSE stream ended')));

        expect(result.current.connection).toBe('fallback');
        expect(result.current.fallbackReason).toBe('unavailable');
    });

    it('exposes reconnecting attempts and recovers to live on reopen', () => {
        const { result } = renderHook(() => useNotePipelineStream(42, true), { wrapper });

        act(() => captured?.options.onOpen?.());
        act(() => captured?.options.onReconnect?.(2, 2000));
        expect(result.current.connection).toBe('reconnecting');
        expect(result.current.reconnectAttempt).toBe(2);

        act(() => captured?.options.onOpen?.());
        expect(result.current.connection).toBe('live');
        expect(result.current.reconnectAttempt).toBe(0);
    });

    it('ignores malformed payloads instead of breaking', () => {
        const { result } = renderHook(() => useNotePipelineStream(42, true), { wrapper });

        emit('plain text');
        emit(null);
        emit({ event_type: 'something_else', agent_name: 'macro' });
        emit({ event_type: 'agent_started', timestamp: 't' }); // no agent_name

        expect(result.current.steps).toEqual([]);
    });

    it('closes the stream on unmount and when disabled', () => {
        const { rerender, unmount } = renderHook(
            ({ enabled }) => useNotePipelineStream(42, enabled),
            { wrapper, initialProps: { enabled: true } },
        );
        rerender({ enabled: false });
        expect(closeSpy).toHaveBeenCalledOnce();
        unmount();
    });
});

describe('pipeline event helpers', () => {
    it('labels known agents and prettifies unknown ones', () => {
        expect(pipelineAgentLabel('editor')).toBe('Writing the note');
        expect(pipelineAgentLabel('approval_gate')).toBe('Approval check');
        expect(pipelineAgentLabel('news_scraper')).toBe('News scraper');
    });

    it('re-started agents go back to running without duplicating the row', () => {
        let steps = applyPipelineEvent([], {
            event_type: 'agent_completed',
            agent_name: 'company',
            timestamp: 't',
        });
        steps = applyPipelineEvent(steps, {
            event_type: 'agent_started',
            agent_name: 'company',
            timestamp: 't',
        });
        expect(steps).toEqual([
            { agent: 'company', label: 'Company analysis', state: 'running' },
        ]);
    });

    it('guards event shapes', () => {
        expect(isPipelineEvent({ event_type: 'note_ready' })).toBe(true);
        expect(isPipelineEvent({ event_type: 'heartbeat' })).toBe(false);
        expect(isPipelineEvent('note_ready')).toBe(false);
        expect(isPipelineEvent(undefined)).toBe(false);
    });
});
