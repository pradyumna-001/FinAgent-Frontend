import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { triggerPipeline } from '@/api/morningNotes';
import { listPortfolios } from '@/api/portfolios';
import { useAddToast } from '@/stores/uiStore';
import type { Portfolio, TriggerRequest, TriggerResponse } from '@/types/api';

export const portfoliosQueryKey = ['portfolios'] as const;

/**
 * Portfolios the signed-in manager can trigger a note for.
 * Only fetched while the trigger modal is open (enabled flag).
 * NOTE: GET /portfolios is an assumed contract — see src/api/portfolios.ts.
 */
export function usePortfolios(enabled: boolean) {
    return useQuery<Portfolio[]>({
        queryKey: portfoliosQueryKey,
        queryFn: listPortfolios,
        enabled,
    });
}

/**
 * POST /pipeline/trigger (202). On success the note list is invalidated so
 * the new pending/generating note shows up and the list's own polling
 * (useMorningNotes) tracks it; when the response carries the canonical
 * integer note id the caller navigates to the detail screen, where the
 * SSE stream shows live pipeline progress.
 */
export function useTriggerNote() {
    const queryClient = useQueryClient();
    const addToast = useAddToast();
    return useMutation<TriggerResponse, unknown, TriggerRequest>({
        mutationFn: (payload: TriggerRequest) => triggerPipeline(payload),
        onSuccess: (response) => {
            void queryClient.invalidateQueries({ queryKey: ['morning-notes'] });
            addToast({
                type: 'success',
                message: `Note generation started for ${response.tickers_count} ticker${response.tickers_count === 1 ? '' : 's'}.`,
            });
        },
    });
}

/**
 * The detail route and SSE stream key on the integer note id. Backend main
 * still returns a UUID morning_note_id from the trigger (the open backend
 * fix makes it the integer id); only navigate when it is really an integer,
 * never guess a route from a UUID.
 */
export function triggeredNoteId(response: TriggerResponse): number | null {
    const id = response.morning_note_id;
    return typeof id === 'number' && Number.isInteger(id) && id > 0 ? id : null;
}
