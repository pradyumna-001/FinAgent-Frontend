import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { subscribeSse, type SseConnectionError } from '@/api/sse';
import { morningNoteQueryKey, morningNotesQueryKey } from '@/hooks/useMorningNotes';
import type { PipelineEvent } from '@/types/api';

/**
 * Live pipeline progress for one morning note, via
 * GET /morning-notes/{id}/stream (fetch-based SSE, see src/api/sse.ts).
 *
 * Backend contract, verified against pradyumna-001/FinAgent main
 * (app/api/routes/morning_notes.py, app/services/sse.py):
 * - The stream only exists while a run is active: no active run -> 404.
 *   That is a normal state (queued, already finished, other process), not
 *   an error worth alarming the analyst about.
 * - Events are not replayed: anything emitted before subscribing is lost,
 *   and the stream is not closed after `note_ready`. So the client closes
 *   on the terminal event, and the detail query keeps its 5s polling as
 *   the safety net that settles the screen either way.
 * - `pipeline_failed` is not emitted by the current backend; handled
 *   defensively so a future emitter settles the UI the same way.
 */

export type PipelineConnection =
    | 'idle'
    | 'connecting'
    | 'live'
    | 'reconnecting'
    | 'fallback'
    | 'ready'
    | 'failed';

export type PipelineFallbackReason = 'no-active-run' | 'unavailable';

export interface PipelineStep {
    agent: string;
    label: string;
    state: 'running' | 'completed';
}

export interface NotePipelineStream {
    connection: PipelineConnection;
    steps: PipelineStep[];
    /** 1-based attempt while `connection === 'reconnecting'`, else 0. */
    reconnectAttempt: number;
    fallbackReason: PipelineFallbackReason | null;
}

const AGENT_LABELS: Record<string, string> = {
    macro: 'Macro context',
    company: 'Company analysis',
    quant: 'Quant analysis',
    risk: 'Risk review',
    editor: 'Writing the note',
    approval_gate: 'Approval check',
    finalize: 'Finalizing',
    persist: 'Saving the note',
    send: 'Sending the note',
    send_full_note: 'Sending the full note',
};

/** Human label for a pipeline agent; unknown agents are prettified. */
export function pipelineAgentLabel(agent: string): string {
    const known = AGENT_LABELS[agent];
    if (known) return known;
    const words = agent.replace(/[_-]+/g, ' ').trim();
    return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Pipeline step';
}

/** Defensive guard: the stream payload is untrusted JSON. */
export function isPipelineEvent(data: unknown): data is PipelineEvent {
    if (typeof data !== 'object' || data === null) return false;
    const eventType = (data as { event_type?: unknown }).event_type;
    return (
        eventType === 'agent_started' ||
        eventType === 'agent_completed' ||
        eventType === 'note_ready' ||
        eventType === 'pipeline_failed'
    );
}

/**
 * Fold one event into the step list: first-seen order is kept, an agent
 * that starts again after completing (e.g. per-ticker passes) goes back
 * to running instead of duplicating the row.
 */
export function applyPipelineEvent(steps: PipelineStep[], event: PipelineEvent): PipelineStep[] {
    if (event.event_type !== 'agent_started' && event.event_type !== 'agent_completed') {
        return steps;
    }
    const agent = typeof event.agent_name === 'string' ? event.agent_name : '';
    if (!agent) return steps;
    const state = event.event_type === 'agent_started' ? 'running' : 'completed';
    const existing = steps.findIndex((step) => step.agent === agent);
    if (existing === -1) {
        return [...steps, { agent, label: pipelineAgentLabel(agent), state }];
    }
    if (steps[existing].state === state) return steps;
    return steps.map((step, index) => (index === existing ? { ...step, state } : step));
}

const INITIAL: NotePipelineStream = {
    connection: 'idle',
    steps: [],
    reconnectAttempt: 0,
    fallbackReason: null,
};

/**
 * Subscribe while `enabled` (note pending/generating). On the terminal
 * event the stream is closed and the detail + list queries are
 * invalidated so the screen settles on the persisted status.
 */
export function useNotePipelineStream(noteId: number, enabled: boolean): NotePipelineStream {
    const queryClient = useQueryClient();
    const active = enabled && Number.isInteger(noteId) && noteId > 0;
    const key = active ? `${noteId}` : '';
    // State is keyed by note so switching notes (or disabling) derives
    // back to idle/connecting without a synchronous setState in the effect.
    const [state, setState] = useState<{ key: string; stream: NotePipelineStream }>({
        key: '',
        stream: INITIAL,
    });
    const clientRef = useRef<{ close: () => void } | null>(null);

    useEffect(() => {
        if (!active) return;
        let settled = false;
        const update = (fn: (prev: NotePipelineStream) => NotePipelineStream) =>
            setState((prev) => ({ key, stream: fn(prev.key === key ? prev.stream : INITIAL) }));

        const settle = (connection: 'ready' | 'failed') => {
            if (settled) return;
            settled = true;
            clientRef.current?.close();
            update((prev) => ({ ...prev, connection, reconnectAttempt: 0 }));
            void queryClient.invalidateQueries({ queryKey: morningNoteQueryKey(noteId) });
            void queryClient.invalidateQueries({ queryKey: morningNotesQueryKey });
        };

        const client = subscribeSse<unknown>(`/morning-notes/${noteId}/stream`, {
            onOpen: () => {
                if (!settled) {
                    update((prev) => ({ ...prev, connection: 'live', reconnectAttempt: 0 }));
                }
            },
            onReconnect: (attempt) => {
                if (!settled) {
                    update((prev) => ({
                        ...prev,
                        connection: 'reconnecting',
                        reconnectAttempt: attempt,
                    }));
                }
            },
            onEvent: (sseEvent) => {
                if (settled || !isPipelineEvent(sseEvent.data)) return;
                const event = sseEvent.data;
                if (event.event_type === 'note_ready') {
                    settle('ready');
                } else if (event.event_type === 'pipeline_failed') {
                    settle('failed');
                } else {
                    update((prev) => ({
                        ...prev,
                        connection: 'live',
                        reconnectAttempt: 0,
                        steps: applyPipelineEvent(prev.steps, event),
                    }));
                }
            },
            onError: (error: SseConnectionError) => {
                if (settled) return;
                settled = true;
                update((prev) => ({
                    ...prev,
                    connection: 'fallback',
                    reconnectAttempt: 0,
                    // 404 = no active run for this note right now; the
                    // polling safety net owns the screen from here.
                    fallbackReason: error.status === 404 ? 'no-active-run' : 'unavailable',
                }));
            },
        });
        clientRef.current = client;

        return () => {
            settled = true;
            client.close();
            if (clientRef.current === client) clientRef.current = null;
        };
    }, [noteId, active, key, queryClient]);

    if (!active) return INITIAL;
    return state.key === key ? state.stream : { ...INITIAL, connection: 'connecting' };
}
