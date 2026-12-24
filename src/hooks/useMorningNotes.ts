import { useQuery } from '@tanstack/react-query';
import { getMorningNote, listMorningNotes } from '@/api/morningNotes';
import type { MorningNoteDetail, MorningNoteListItem } from '@/types/api';

export const morningNotesQueryKey = ['morning-notes'] as const;

export function morningNoteQueryKey(noteId: number) {
    return ['morning-notes', noteId] as const;
}

function isInFlight(status: string | undefined): boolean {
    return status === 'pending' || status === 'generating';
}

/**
 * GET /morning-notes. While any note is still being generated the list
 * refreshes itself every 10s. The list deliberately does not open SSE
 * streams: the backend queue has a single consumer per run, so a list
 * subscription would steal events from the detail screen, which is
 * where live progress lives (useNotePipelineStream).
 */
export function useMorningNotes() {
    return useQuery<MorningNoteListItem[]>({
        queryKey: morningNotesQueryKey,
        queryFn: listMorningNotes,
        refetchInterval: (query) =>
            query.state.data?.some((note) => isInFlight(note.status)) ? 10_000 : false,
    });
}

/**
 * GET /morning-notes/{id}. Disabled for a non-positive/non-integer id
 * (bad route param). Polls every 5s while the note is pending or
 * generating: the SSE stream (useNotePipelineStream) shows live steps,
 * but events are not replayed, so polling is the safety net that
 * settles the screen even if the terminal event was missed.
 */
export function useMorningNote(noteId: number) {
    const valid = Number.isInteger(noteId) && noteId > 0;
    return useQuery<MorningNoteDetail>({
        queryKey: morningNoteQueryKey(noteId),
        queryFn: () => getMorningNote(noteId),
        enabled: valid,
        refetchInterval: (query) =>
            isInFlight(query.state.data?.status) ? 5_000 : false,
    });
}
